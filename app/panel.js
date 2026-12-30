// W2 Looms · app/panel.js — The drill-down panel: benchmark, best, loom and head-group details.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- Drill-down panel (benchmark, best, loom, head group)
const BMETA = {
  rpm: {label: 'RPM', unit: 'machine picks/min', fmt: (x) => f0(x), best: 'high'},
  erpm: {label: 'Effective RPM', unit: 'machine picks/min of run + stop time', fmt: (x) => f0(x), best: 'high'},
  apk: {label: 'Air per 1,000 picks', unit: 'ft³ / 1,000 picks', fmt: (x) => f1(x), best: 'low'},
  main_max: {label: 'Main pressure (day max)', unit: 'kgf/cm²', fmt: (x) => f2(x), best: 'low'},
  main: {label: 'Main pressure (run-weighted avg)', unit: 'kgf/cm²', fmt: (x) => f2(x), best: 'low'},
  warp_rate: {label: 'Warp break rate, middle loom-day', unit: 'per 100k machine picks', fmt: (x) => f2(x), best: 'low'}};
const stopKey = (e) => e.stopPropagation();
const pctText = (p) => p === 50 ? 'median' : `${f0(p)}th percentile`;
// A benchmark or best figure that opens the loom-days behind it. view 'cfm' shows the air figure as CFM.
function bmBtn(text, w, hg, m, opts = {}) {
  const b = bench(w, hg); const best = opts.kind === 'best';
  if (!b || !b.runs || !b.runs[m] || (best && !bestRec(w, hg, m))) return el('span', {class: opts.miss ? 'miss' : null, text});
  return el('button', {type: 'button', class: 'bmb' + (opts.miss ? ' miss' : '') + (best ? ' best' : ''), text,
    title: best ? 'See the best loom-day' : 'See the loom-days behind this benchmark',
    'aria-label': `${text}: show the ${best ? 'best loom-day' : 'loom-days behind the benchmark'} for ${BMETA[m].label}, ${hg}, ${w} cm`,
    onclick: (e) => { e.stopPropagation(); openBm(w, hg, m, opts); }, onkeydown: stopKey});
}
// Loom numbers and head groups anywhere on the page open their own details for the date shown.
// Round L1: ctx = {hg, w} when the link sits in a list of one head group's looms; the loom dashboard then steps through that
// list in the order it is shown (its Sorting basis), read from the table at the moment of the click.
// Round WD1 (Divyam, 24 Dec 2026; spec section 7): a loom number never stands without its quality, so the link prints it itself, in brackets after the
// number. o: {beside: true} = the quality stands in the same row or label (a heading over a list does not count), so only the link; {from, to} = the
// qualities of a period (else the day shown).
function loomLink(loom, date, label, ctx, o) {
  const day = date || D.latest, q = loomQTxt(loom, (o && o.from) || day, (o && o.to) || day);
  const a = el('button', {type: 'button', class: 'lk', 'data-loom': String(loom), text: label != null ? label : String(loom), title: `Loom ${loom}${q}: details`,
    'aria-label': `Loom ${loom}${q}: show details`, onclick: (e) => { e.stopPropagation(); openLoom(+loom, date || D.latest, ctx ? lsListCtx(ctx, e.currentTarget) : null); }, onkeydown: stopKey});
  return q && !(o && o.beside) ? el('span', {class: 'lq'}, a, el('span', {class: 'lqn', text: q})) : a;
}
// The looms of the table a link sits in, top to bottom: the first loom link of each row. MB6: a new page's table gives its own list (ctx a function: frame.js npListOf)
function lsListCtx(ctx, btn) {
  if (typeof ctx === 'function') return ctx(btn);
  const t = btn && btn.closest ? btn.closest('table') : null;
  const looms = [];
  if (t) for (const tr of t.querySelectorAll(':scope > tbody > tr')) { const a = tr.querySelector(':scope > td button.lk[data-loom]'); const l = a ? +a.dataset.loom : null; if (l != null && !looms.includes(l)) looms.push(l); }
  return looms.length ? {hg: ctx.hg, w: String(ctx.w), looms} : null;
}
// A head group carries its linked fabric's name, which can be the same on both loom widths, so the width rides beside it as a
// small label (Divyam, 12 Nov 2026).
const wTag = (w) => (String(w) === '190' || String(w) === '280') ? el('span', {class: 'wtag' + (String(w) === '190' ? ' n190' : ''), text: String(w), title: `${w} cm loom`, 'aria-hidden': 'true'}) : null;
function hgLink(hg, w, date, label) {
  if (!hg || hg === 'Unassigned' || hg === '—') return el('span', {'data-hg': hg || '', text: label || hg || '—'});
  return el('button', {type: 'button', class: 'hgl', 'data-hg': hg, 'data-w': w ? String(w) : null, title: `${hg}${w ? ', ' + w + ' cm' : ''}: benchmark and looms`,
    'aria-label': `${hg}${w ? ', ' + w + ' cm' : ''}: show benchmark and looms`, onclick: (e) => { e.stopPropagation(); openHg(hg, w, date || D.latest); }, onkeydown: stopKey},
    label || hg, label ? null : wTag(w));
}
// Turn "Loom 12" in alert text into a link.
// K chain R2 (6.1): q = true also puts the loom's quality in brackets after it (loomLinkQ), unless the text already gives
// one beside it (" (…" or " · …" straight after the number). WD1: always, q or not (a loom number never stands without its quality).
function linkify(text, date, q) {
  const parts = String(text).split(/(\b[Ll]oom \d{1,2}\b)/);
  return parts.map((p, i) => { const m = /^[Ll]oom (\d{1,2})$/.exec(p); if (!m || !(D.machine || {})[m[1]]) return p;
    return !/^ (\(|·)/.test(parts[i + 1] || '') ? loomLinkQ(+m[1], date || D.latest, null, p) : loomLink(+m[1], date, p, null, {beside: true}); });
}

let dlg = null; const STACK = []; let LSTEP_PANEL = null;
function panelEl() {
  if (!dlg) {
    dlg = el('dialog', {class: 'bmp', 'aria-labelledby': 'bmp-t'});
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => { if (!dlg.open) STACK.length = 0; });   // the event comes late: a sheet opened again meanwhile keeps its views
    dlg.addEventListener('keydown', (e) => lsKey(e, LSTEP_PANEL));   // Round L1: ← → step the looms of the view's head group
    document.body.append(dlg);
  }
  return dlg;
}
function pushView(fn) { if (npLater(() => pushView(fn))) return; const d = panelEl(); if (!d.open) STACK.length = 0; STACK.push(fn); drawPanel(); if (!d.open) openDlg(d); }
function drawPanel(keepScroll) {
  const d = panelEl(); if (!STACK.length) return;
  LSTEP_PANEL = null;   // the top view sets it again if it has a loom stepper
  const y = d.scrollTop; const v = STACK[STACK.length - 1]();
  d.replaceChildren(
    el('div', {class: 'hd'},
      STACK.length > 1 ? el('button', {class: 'back', type: 'button', text: '‹ Back', onclick: () => { STACK.pop(); drawPanel(); }}) : null,
      el('div', {class: 'ttl'}, el('h2', {id: 'bmp-t', text: v.title}), v.sub ? el('div', {class: 'lead'}, v.sub) : null),
      el('button', {class: 'x', type: 'button', 'aria-label': 'Close', text: '×', onclick: () => d.close()})),
    el('div', {class: 'bd'}, ...v.body.filter(Boolean)));
  fixPlurals(d); collapseTables(d, false);
  d.scrollTop = keepScroll ? y : 0;
}
// Everything over the page closes: the sheet, and the loom dashboard under it (its address becomes the tab's)
const closePanel = () => { if (dlg && dlg.open) dlg.close(); if (typeof ldDrop === 'function') ldDrop(); };

// One table layout for loom-day records everywhere in the panel and the Benchmarks tab. Divyam, 30 Dec 2026: a loom-day's breaks are counts, warp and weft, never a rate.
const RCOLS = [['Date'], ['Loom'], ['Head group'], ['RPM', 'machine picks/min', 'rpm'], ['Eff', '%', 'eff'], ['Eff. RPM', 'RPM × eff', 'erpm'], ['CFM', 'ft³/min running', 'cfm'], ['Air', 'ft³/1,000 picks', 'apk'],
  ['Main max', 'kgf/cm²', 'main_max'], ['Warp', 'breaks', 'warp'], ['Weft', 'breaks', 'weft'], ['Picks', 'lakh', 'picks'],
  ['Beam'], ['Run', 'h'], ['Style as uploaded']];
function runTable(recs, w, hg, opts = {}) {
  const hl = opts.hl === 'warp_rate' ? 'warp' : opts.hl, cols = RCOLS.filter((c) => (opts.hgCol || c[0] !== 'Head group') && (!opts.noLoom || c[0] !== 'Loom'));
  const lead = opts.lead || [];
  const t = el('table');
  t.append(el('thead', {}, el('tr', {}, [...lead.map((c) => th(c[0], c[1], true)), ...cols.map((c) => {
    const h = th(c[0], c[1], !!c[2] || c[0] === 'Run' || c[0] === 'Loom'); if (c[2] && c[2] === hl) h.classList.add('hl'); return h; })])));
  const tb = el('tbody');
  for (const x of recs) {
    if (x.__row) { tb.append(x.__row); continue; }
    const xw = x.width || w, xh = x.hg || hg;
    const fp = ok(x.fpicks) ? x.fpicks : (x.picks || 0) * pf(xw, xh);
    const v = {rpm: f0(x.rpm), eff: f1(x.eff), erpm: f0(ok(x.erpm) ? x.erpm : erpmOf(x)), cfm: f1(x.cfm), apk: f1(x.apk), main: f2(x.main), main_max: f2(x.main_max), warp: f0(x.warp), weft: f0(x.weft), picks: f2(fp / PICK_LAKH)};
    tb.append(el('tr', {class: opts.rowClass ? opts.rowClass(x) : null}, ...lead.map((c) => el('td', {class: 'num'}, c[2](x))), ...cols.map((c) => {
      if (c[0] === 'Date') return el('td', {class: 'd', text: dfmt(x.date)});
      if (c[0] === 'Loom') return el('td', {class: 'num'}, loomLink(x.loom, x.date, null, null, {beside: !!opts.hgCol}), el('div', {class: 'note', text: x.type || ''}));
      if (c[0] === 'Head group') return el('td', {}, hgLink(x.hg, xw, x.date));
      if (c[0] === 'Beam') return el('td', {class: 'mono d', text: x.beam || '—'});
      if (c[0] === 'Run') return el('td', {class: 'num', text: f1(x.run / 60)});
      if (c[0] === 'Style as uploaded') return el('td', {class: 'mono', text: (x.styles || []).join(', ') || '—'});
      return el('td', {class: 'num' + (c[2] === hl ? ' hl' : ''), text: v[c[2]]});
    })));
  }
  t.append(tb);
  return el('div', {class: 'tablebox'}, t);
}

// WD2 (spec 6c): the warp benchmark in one line, above the middle loom-day's own detail
function wpLead(w, hg) {
  const B = wpBench(D, D.latest), b = B.of(w, hg), mv = wfMoveTxt(w, hg, 'warp');
  if (!b) return el('p', {class: 'note', text: 'No warp benchmark yet: no loom at this width has 3 clean days and 20 lakh machine picks in 14 days. Next: nothing to do, it comes with more running.'});
  return el('div', {}, el('div', {class: 'lead'}, 'Warp benchmark ', el('b', {text: brkRef(b.v, brkKQ(D, w, hg, D.latest), 'breaks a loom a day')}), ` · ${wpTxt(b)}${mv ? ` · ${mv}` : ''}`),
    el('p', {class: 'note', text: `Each loom's lowest ${WF.win}-day average in the last ${WF.hold} days (${stSpan([B.from, B.to])}, ${WF.days} clean days and ${WF.lakh} lakh machine picks or more in it); the benchmark is the level the best quarter of them reached, since one good beam can make one loom look best. Under ${WF.looms} looms it is estimated from every loom at the width, or its own best loom if lower.${wfPast()}`}));
}
// Benchmark (percentile) or best loom-day for one metric of one quality: the content of the panel and of the Benchmarks tab.
function bmDetail(w, hg, m, kind, opts = {}) {
  const b = bench(w, hg); const R = b && b.runs && b.runs[m]; const M = BMETA[m];
  if (!R) return [el('div', {class: 'empty', text: 'No benchmark for this metric yet.'})];
  const asCfm = opts.view === 'cfm' && m === 'apk';
  const pctTxt = pctText(R.pct);
  const out = [];
  const cfmNote = (v, label) => asCfm ? el('p', {class: 'scopenote', text: `CFM figures on the page are this air figure converted at each loom's own speed: ${label} CFM = ${M.fmt(v)} × RPM ÷ 1,000${pf(w, hg) === 2 ? ' × 2 (double panna)' : ''}.${ok(opts.rpm) ? ` At ${f0(opts.rpm)} RPM that is ${f1(cfmOf(v, w, hg, opts.rpm))} CFM.` : ''} The loom-days below set the air figure; their own CFM is in the CFM column.`}) : null;
  if (kind === 'best') {
    const r = bestRec(w, hg, m);
    if (!r) return [el('div', {class: 'empty', text: m === 'warp_rate' ? 'Warp breaks have no best loom-day: the benchmark is what the best quarter of looms reached over 14 days.' : 'No loom-day to show.'})];
    const gap = ok(R.value) ? (M.best === 'high' ? r[m] - R.value : R.value - r[m]) : null;
    out.push(el('div', {class: 'lead'}, `Best ${m === 'rpm' ? 'RPM' : m === 'erpm' ? 'effective RPM' : M.label.charAt(0).toLowerCase() + M.label.slice(1)} `, el('b', {text: `${M.fmt(r[m])} ${M.unit}`}),
      ok(gap) ? ` · ${M.fmt(Math.abs(gap))} ${M.best === 'high' ? 'faster than' : 'below'} the ${pctTxt} benchmark of ${M.fmt(R.value)}` : '',
      ` · the ${M.best === 'high' ? 'fastest' : 'lowest'} of ${R.of} counted loom-days${b.runs[m].best && !R.local ? '' : ' kept on this page'}`));
    out.push(cfmNote(r[m], 'best'));
    out.push(runTable([r], w, hg, {hl: m}));
    return out;
  }
  if (m === 'warp_rate') out.push(wpLead(w, hg));
  const tie = R.hi && Math.abs(R.hi[m] - R.lo[m]) < 1e-9;
  out.push(el('div', {class: 'lead'}, `${asCfm ? 'Air per 1,000 picks (shown as CFM on the page)' : M.label}${m === 'warp_rate' ? '' : ' benchmark'} `, el('b', {text: `${M.fmt(R.value)} ${M.unit}`}),
    ` · ${pctTxt} of ${R.of} counted loom-days${R.local ? ' kept on this page' : ''} · `, benchTag(b)));
  if (m === 'erpm') out.push(el('p', {class: 'scopenote', text: `Effective RPM = RPM × efficiency ÷ 100, the picks a loom makes per minute of run plus stop time. Target effective RPM = ${f0(erpmTgt() * 100)}% of the target RPM.`}));
  out.push(cfmNote(R.value, 'benchmark'));
  const pair = [[R.lo, R.lo_w], [R.hi, R.hi_w]].filter((p) => p[0]);
  out.push(el('div', {}, el('h3', {text: R.hi && !tie ? 'The two loom-days either side of ' + (m === 'warp_rate' ? 'the middle' : 'the benchmark') : 'The loom-day at ' + (m === 'warp_rate' ? 'the middle' : 'the benchmark')}),
    el('p', {class: 'note', text: R.hi && !tie ? `The ${pctTxt} falls at position ${f2(R.pos + 1)} of ${R.of} counted loom-days, between these two. Weight = how much each contributes.` : `The ${pctTxt} lands on this loom-day.`}),
    runTable(pair.map((p) => Object.assign({}, p[0], {__w: p[1]})), w, hg, {hl: m, lead: [['Weight', null, (x) => R.hi ? `${f0(x.__w * 100)}%` : '100%']]}),
    el('div', {class: 'formula', text: R.hi && !tie ? `${M.fmt(R.lo[m])} × ${f2(R.lo_w)} + ${M.fmt(R.hi[m])} × ${f2(R.hi_w)} = ${M.fmt(R.value)} ${M.unit}`
      : `${M.fmt(R.value)} ${M.unit}${tie ? ' (both loom-days either side have this value)' : ''}`})));
  if (R.pct !== 50) {
    const B = betterRecs(w, hg, m);
    out.push(el('div', {}, el('h3', {text: `Loom-days ${M.best === 'high' ? 'at or above' : 'at or below'} the benchmark (${B.n})`}),
      el('p', {class: 'note', text: `These make up the best ${f0(M.best === 'high' ? 100 - R.pct : R.pct)}% that the benchmark is drawn from, ${M.best === 'high' ? 'fastest' : 'lowest'} first.${B.list.length < B.n ? ` Showing the best ${B.list.length}.` : ''}${B.local ? ' From the 60 days kept in detail on this page.' : ''}`}),
      B.list.length ? runTable(B.list, w, hg, {hl: m}) : el('div', {class: 'empty', text: 'None.'})));
  } else {
    out.push(el('p', {class: 'note', text: 'The middle loom-day (the median): half the loom-days are on each side of it. The beam line and the beam alerts are worked from it, never from the benchmark. The table counts each loom-day\'s breaks; the median is of their rates: warp breaks ÷ machine picks × 100k.'}));
  }
  return out;
}
function openBm(w, hg, m, opts = {}) {
  const st = {kind: opts.kind === 'best' ? 'best' : 'pct'};
  pushView(() => {
    const b = bench(w, hg); const R = b.runs[m];
    const seg = BEST_OK[m] ? el('div', {class: 'seg', role: 'group', 'aria-label': 'Benchmark or best'},
      el('button', {type: 'button', 'aria-pressed': st.kind === 'pct' ? 'true' : 'false', text: `Benchmark · ${pctText(R.pct)}`, onclick: () => { st.kind = 'pct'; drawPanel(); }}),
      el('button', {type: 'button', 'aria-pressed': st.kind === 'best' ? 'true' : 'false', text: 'Best loom-day', onclick: () => { st.kind = 'best'; drawPanel(); }})) : null;
    return {title: `${hg} · ${w} cm`, sub: `${opts.view === 'cfm' && m === 'apk' ? 'CFM (from air per 1,000 picks)' : BMETA[m].label}`,
      body: [el('div', {class: 'toolbar', style: 'margin:0'}, seg, el('button', {class: 'link', type: 'button', text: 'All benchmarks and looms for this quality ›', onclick: () => openHg(hg, w, D.latest)})),
        ...bmDetail(w, hg, m, st.kind, opts)]};
  });
}

// Benchmark, best and target for every metric of one quality, against a day's figures (A = agg of loom-days or null).
function benchSummary(w, hg, A, nowLabel, opts = {}) {
  const b = bench(w, hg) || {}, t = tgt(w, hg) || {};
  if (typeof wkPut === 'function') wkPut('A4', wkBench(w, hg, 'rpm'));   // Round J: the RPM benchmark, for its Working
  // R2 (11 Nov 2026): a "Gap worth" column for the owner with the analysis on (fxGapWorth); absent for everyone else
  const G = typeof fxGapWorth === 'function' ? fxGapWorth(w, hg, opts.A0 || A, opts.date || D.latest, opts.loom) : null;
  const gw = (k) => !G ? null : G.loading ? el('span', {class: 'note', text: '…'}) : (G[k] != null ? G[k] : '—');
  const rpm = A && A.rpm;
  const pk = pkey(b);
  const btn = (v, m, fmt, o = {}) => ok(v) ? bmBtn(fmt(v), w, hg, m, o) : '—';
  const worse = (now, ref, hi, tol) => ok(now) && ok(ref) && (hi ? now < ref - tol : now > ref + tol);
  const nowCell = (v, fmt, bad, hi) => el('span', {style: bad ? 'color:var(--bad);font-weight:700' : null, text: fmt(v) + (bad ? (hi ? ' ▼' : ' ▲') : '')});
  const rows = [
    ['RPM', 'machine picks/min', A && nowCell(A.rpm, f0, worse(A.rpm, b.rpm, true, tolRpm(b.rpm || 0)), true), btn(b.rpm, 'rpm', f0), btn(bestVal(w, hg, 'rpm'), 'rpm', f0, {kind: 'best'}), f0(t.rpm), gw('rpm')],
    ['Effective RPM', `RPM × eff · target ${f0(erpmTgt() * 100)}% of target RPM`, A && nowCell(A.erpm, f0, worse(A.erpm, b.erpm, true, tolRpm(b.erpm || 0)), true), btn(b.erpm, 'erpm', f0), btn(bestVal(w, hg, 'erpm'), 'erpm', f0, {kind: 'best'}), f0(tgtE(w, hg)), gw('erpm')],
    ['CFM', 'ft³/min running, at this RPM', A && nowCell(A.cfm, f1, worse(A.cfm, cfmOf(b.apk, w, hg, rpm), false, tolAir(cfmOf(b.apk, w, hg, rpm) || 0))),
      ok(rpm) ? btn(cfmOf(b.apk, w, hg, rpm), 'apk', f1, {view: 'cfm', rpm}) : '—', ok(rpm) ? btn(cfmOf(bestVal(w, hg, 'apk'), w, hg, rpm), 'apk', f1, {kind: 'best', view: 'cfm', rpm}) : '—', f1(t.cfm), gw('cfm')],
    ['Air', 'ft³/1,000 picks' + (pf(w, hg) === 2 ? ', double panna' : ''), A && nowCell(A.apk, f1, worse(A.apk, b.apk, false, tolAir(b.apk || 0))), btn(b.apk, 'apk', f1), btn(bestVal(w, hg, 'apk'), 'apk', f1, {kind: 'best'}), '—', gw('apk')],
    ['Main pressure', 'kgf/cm², day max', A && nowCell(A.main_max, f2, worse(A.main_max, b[pk], false, LIM('pressure_tol_kgf'))), btn(b[pk], pk, f2), btn(bestVal(w, hg, pk), pk, f2, {kind: 'best'}), 'the best', G ? '—' : null],   // Round A2: the pressure target is the best
    ['Efficiency', '%', A && nowCell(A.eff, f1, A.eff < EFF_BAD(), true), `line ${f0(EFF_BAD())}`, '—', '—', gw('eff')],
    ['Warp breaks', BRK_U, A && brkDayC(A.warpRate, A.warp, A.warpK), btn(b.warp_med, 'warp_rate', f2), '—', '—', G ? '—' : null]];
  // WD2: warp breaks against the warp benchmark, the middle loom-day (the median) beside it, and the picks lost above the benchmark
  const wb = wpBench(D, D.latest).of(w, hg), wr = rows[rows.length - 1], wd = opts.date || D.latest, wL = (D.loomdays || []).filter((x) => x.date === wd && String(x.width) === String(w) && x.hg === hg && (opts.loom ? x.loom === opts.loom : x.run >= MIN_RUN()));
  const wl = wb && A ? bkLost(D, D.latest, !opts.loom && cqBasis() === 'run' ? cqRecs(D, wL) : wL, 'warp', [wd]) : null;
  if (wl) wr[2] = el('span', {}, brkDayC(A.warpRate, A.warp, A.warpK), el('div', {class: 'note wpn', text: `${wb.v > 0 ? `${bkTimes(A.warpRate / wb.v, 2)} · ` : ''}${wl.v == null ? 'picks lost —' : opts.loom ? lostTxt(wl.rows[0].lost) : wl.v > 0 ? `${lostLk(wl.v)} lakh picks lost` : 'no picks lost'}`}));
  const wk = A && ok(A.warpK) ? A.warpK : brkKQ(D, w, hg, D.latest);   // the picks and hours the benchmark is told on: the same looms', or the quality's own last days
  wr[3] = el('span', {}, wb ? brkDayC(wb.v, null, wk) : '—', wb ? el('div', {class: 'note wpn', text: wpTxt(wb)}) : null, ok(b.warp_med) ? el('div', {class: 'note wpn'}, 'middle loom-day ', btn(b.warp_med, 'warp_rate', f2)) : null);
  // Divyam, 30 Dec 2026: one loom on one day is told by its number of breaks, against what the benchmark allows on that day's picks
  const lb = opts.loom && A ? [['warp', wb, wr], ['weft', wfBench(D, D.latest).of(w, hg), ['Weft breaks', '', null, null, '—', '—', G ? '—' : null]]].map(([k, B, r]) => {
    const n = A[k], al = brkAllowed(B && B.v, A.picks), L = bkLost(D, D.latest, wL, k, [wd]).rows[0];
    r[1] = 'that day'; r[2] = ok(n) ? el('span', {}, f0(n), L && L.lost != null ? el('div', {class: 'note wpn', text: lostTxt(L.lost)}) : null) : '—';
    r[3] = el('span', {}, f1(al), B ? el('div', {class: 'note wpn', text: `for its picks that day, at ${f2(B.v)} per 100k machine picks`}) : null, k === 'warp' && ok(b.warp_med) ? el('div', {class: 'note wpn'}, 'middle loom-day ', btn(b.warp_med, 'warp_rate', f2)) : null);
    return {r, n, al}; }) : null;
  if (lb) rows.push(lb[1].r);
  const t2 = el('table');
  // Round C3 (audit #23): a Range column, the Targets tab's small bar (now, benchmark tick, best dot, target diamond)
  const rcfm = (v) => ok(rpm) ? cfmOf(v, w, hg, rpm) : null;
  const rv = [[A && A.rpm, b.rpm, bestVal(w, hg, 'rpm'), t.rpm, f0], [A && A.erpm, b.erpm, bestVal(w, hg, 'erpm'), tgtE(w, hg), f0], [A && A.cfm, rcfm(b.apk), rcfm(bestVal(w, hg, 'apk')), t.cfm, f1],
    [A && A.apk, b.apk, bestVal(w, hg, 'apk'), null, f1], [A && A.main_max, b[pk], bestVal(w, hg, pk), null, f2], [A && A.eff, EFF_BAD(), null, null, f1], ...(lb ? lb.map((x) => [x.n, x.al, null, null, f1]) : [[A && brkPd(A.warpRate, wk), wb ? brkPd(wb.v, wk) : null, null, null, f1]])];
  const rb = (i) => { const [now, bm, best, tg, fmt] = rv[i]; return typeof rangeBar === 'function' ? rangeBar({now, bm, best, tg, fmt, w: 110, aria: `${rows[i][0]}: now, benchmark${i === 5 ? ' (the line)' : ''}, best and target`, title: i === 5 ? `now ${ok(now) ? fmt(now) : '—'} · the ${f0(bm)}% line` : null}) : null; };
  t2.append(el('thead', {}, el('tr', {}, th('Metric'), th(nowLabel || 'This day', null, true), th('Benchmark', null, true), th('Best', 'single loom-day', true), th('Target', null, true), th('Range', 'now · bm · best · tgt'), G ? th('Gap worth', '₹ a day, to benchmark', true) : null)));
  const tb = el('tbody');
  rows.forEach((r, i) => tb.append(el('tr', {}, el('td', {}, el('b', {text: r[0]}), el('div', {class: 'note', text: r[1]})),
    el('td', {class: 'num'}, A ? r[2] : '—'), el('td', {class: 'num hl'}, r[3]), el('td', {class: 'num'}, r[4]), el('td', {class: 'num'}, r[5]), el('td', {class: 'rbc'}, rb(i)), G ? el('td', {class: 'num'}, A ? r[6] : '—') : null)));
  t2.append(tb);
  // Round C3 (#23): the Range column's key
  const rkey = typeof legendShape === 'function' ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, legendShape('bar'), 'now'), el('span', {class: 'lg'}, legendShape('tick'), 'benchmark (efficiency: the line)'), el('span', {class: 'lg'}, legendShape('circle'), 'best'), el('span', {class: 'lg'}, legendShape('diamond'), 'target')) : null;
  return el('div', {}, el('div', {class: 'tablebox'}, t2), rkey, G && !G.loading && A ? el('p', {class: 'note', text: G.note + (opts.A0 && cqBasis() === 'run' ? ' Rupees are As run: they come from every shift\'s gap, not from the Running only figures beside them.' : '')}) : null);
}

// Panna switch for a 280 cm head group (default double panna).
const PANNA_MSG = {};
function pannaSwitch(w, hg) {
  if (String(w) !== '280' || !hg || hg === 'Unassigned') return null;
  const single = SINGLE.has(hg);
  const set = async (toSingle) => {
    if (toSingle === SINGLE.has(hg)) return;
    if (!db) { PANNA_MSG[hg] = ['err', 'Saving is not connected yet.']; refreshAll(); return; }
    const prev = new Set(SINGLE);
    if (toSingle) SINGLE.add(hg); else SINGLE.delete(hg);
    PANNA_MSG[hg] = ['note', 'Saving…']; refreshAll();
    try {
      const root = hgRootOf(w, hg);   // saved under the Style-map name (12 Nov 2026)
      if (SINGLE_RAW) { for (const r of hgKeys(w, hg)) SINGLE_RAW.delete(r); if (toSingle) SINGLE_RAW.add(root); }
      if (toSingle) await db.collection('targets').doc(pannaId(w, root)).set({width: '280', hg: root});
      else for (const id of hgPannaIds(w, hg)) await db.collection('targets').doc(id).delete();   // every member of a merged group, and any stray
      PANNA_MSG[hg] = ['saved', `Saved: ${toSingle ? 'single' : 'double'} panna`];
    } catch (e) { SINGLE = prev; PANNA_MSG[hg] = ['err', saveFail(e, 'save', '')]; }
    refreshAll();
  };
  const msg = PANNA_MSG[hg];
  return el('div', {class: 'sw'}, el('div', {class: 'seg', role: 'group', 'aria-label': `Panna for ${hg}`},
    el('button', {type: 'button', 'aria-pressed': single ? 'false' : 'true', text: 'Double panna', onclick: (e) => { e.stopPropagation(); set(false); }}),
    el('button', {type: 'button', 'aria-pressed': single ? 'true' : 'false', text: 'Single panna', onclick: (e) => { e.stopPropagation(); set(true); }})),
    msg ? el('span', {class: msg[0], text: msg[1]}) : null);
}
function refreshAll() { applyPanna(D); fxNewData(); render(); if (dlg && dlg.open) drawPanel(true); }

// ---- Round L1 push 1 (Divyam, 29 Nov 2026; design claude/2026-11-29_head-group-loom-navigation-design.md section 3): the
// loom stepper, a bar at the top of every one-loom view: ‹ Loom 41 ▾ › and "3 of 9 · <head group> · <width> cm". ‹ › (and
// ← → on a laptop, while no box is being typed in) go to the previous and next loom of the same head group, wrapping round
// at the end; Loom 41 ▾ lists the group's looms (with the view's figure for the day where it has one) and, last, "Another
// loom or head group…" (the Trend search). The group and its order come from loomStepInfo (calc.js).
// o = {loom, date, ctx, metric, where: 'panel' | 'card' | 'dash', go(loom), pick(subj)}; go/pick redraw the view in place. 'dash' (the loom dashboard) gets the pieces, to set in its head.
const lsTyping = (a) => !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
function lsKey(e, S) {
  if (!S || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || lsTyping(document.activeElement)) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const to = loomStepTo(S.looms, S.loom, e.key === 'ArrowLeft' ? -1 : 1); if (to == null) return;
  e.preventDefault(); e.stopPropagation(); S.go(to, e.key === 'ArrowLeft' ? 'prev' : 'next');
}
// After a step the view is drawn again: put the focus back on the button that was used, so the next step is one press away.
function lsRefocus(root, dir) { const b = root && root.querySelector(`.lstep [data-dir="${dir || 'next'}"]`); if (b) { try { b.focus({preventScroll: true}); } catch (e) { b.focus(); } } }
function lsFigure(loom, date, m) {
  if (!m || m === 'hours' || m === 'looms' || REAL_M.has(m) || HRS_M[m] || !TM[m]) return null;   // never a money figure in the list
  const r = loomMain(D.loomdays, loom, date); const v = r ? slotVal({A: r}, m, true) : null;
  return ok(v) ? trM(m, true).fmt(v) : null;
}
function loomStep(o) {
  const S = loomStepInfo(D.loomdays, o.loom, o.date, o.ctx), g = S.g, n = S.n;
  const day = dfmt(o.date);
  const go = (l, dir) => o.go(l, dir);
  const state = {loom: o.loom, looms: S.looms, go};
  if (o.where === 'panel') LSTEP_PANEL = state;
  const btn = (dir) => {
    const to = loomStepTo(S.looms, o.loom, dir === 'prev' ? -1 : 1);
    return el('button', {type: 'button', class: 'lsb', 'data-dir': dir, disabled: to == null, text: dir === 'prev' ? '‹' : '›',
      title: to == null ? 'No other loom on this head group' : `${dir === 'prev' ? 'Previous' : 'Next'} loom of this head group: ${loomQ(to, o.date)}`,
      'aria-label': to == null ? `${dir === 'prev' ? 'Previous' : 'Next'} loom: none, this is the only loom on this head group` : `${dir === 'prev' ? 'Previous' : 'Next'} loom of this head group: ${loomQ(to, o.date)}`,
      onclick: (e) => { e.stopPropagation(); if (to != null) go(to, dir); }});
  };
  const hgName = !g ? null : g.hg === 'Unassigned' ? 'Unassigned (no head group)' : g.hg;
  const own = S.own;
  const bits = [];
  if (!g) bits.push(`no run on record up to ${day}, so no head group to step through. Next: open "${loomQ(o.loom, o.date)} ▾", then Another loom or head group…`);
  else {
    bits.push(n > 1 ? `${S.i + 1} of ${n}${S.order === 'list' ? ' in this list\'s order' : o.where === 'dash' ? ' looms on this quality' : ''}` : `the only loom on this head group on ${day}`);
    if (o.where !== 'dash' || S.order === 'list') bits.push(hgName, `${g.w} cm`);   // the dashboard's head says the quality itself
    const ownName = own ? (own.hg === 'Unassigned' ? 'Unassigned (no head group)' : own.hg) : null;
    const pl = own && own.src === 'last' ? pfLoom(o.loom, o.date) : [];   // MB2: its reading is missing, it did run
    if (pl.length) bits.push(`no reading on ${day}: the costing file gives it ${f0(pl.reduce((a, x) => a + (x.metres || 0), 0))} m of ${[...new Set(pl.map((x) => x.hg === 'Unassigned' ? `${x.name}, no head group yet` : x.hg))].join(' and ')}, a plant figure`);
    else if (own && own.src === 'last' && pfNoPicks(o.loom, o.date).length) bits.push(`no reading on ${day}, and the costing file gives it no picks per inch, so it is in no total`);
    else if (own && own.src === 'last') bits.push(`no run on ${day}: last ran ${ownName} on ${dfmt(own.on)}`);
    else if (own && S.order === 'list' && (own.hg !== g.hg || own.w !== g.w)) bits.push(`(on ${day} its main run was ${ownName} · ${own.w} cm)`);
    else if (own && own.changed) bits.push(`(changed over on ${day})`);
    if (n < 2) bits.push(`Next: open "${loomQ(o.loom, o.date)} ▾", then Another loom or head group…`);
    else if (pl.length) bits.push(isPlant() ? 'Next: tell the owner' : 'Next: see Missed loom readings on Data health');
    else if (own && own.src === 'last') bits.push(`Next: press › for the next loom, or pick another day${o.where === 'card' ? ' with the date chip' : ''}`);
  }
  const list = el('div', {class: 'lslist', role: 'listbox', 'aria-label': `Looms of ${hgName || 'this head group'}`, hidden: true});
  const mLabel = o.metric && TM[o.metric] && !REAL_M.has(o.metric) && o.metric !== 'hours' && o.metric !== 'looms' && !HRS_M[o.metric] ? TM[o.metric].label : null;
  const fillList = () => {
    const rows = S.looms.map((l) => {
      const f = lsFigure(l, o.date, o.metric), mr = loomMain(D.loomdays, l, o.date), ran = !!mr;
      const short = ran && mr.run < MIN_RUN() ? ` (ran under ${MIN_RUN()} min)` : '';
      return el('button', {type: 'button', role: 'option', class: l === o.loom ? 'on' : null, 'aria-selected': l === o.loom ? 'true' : 'false',
        onclick: (e) => { e.stopPropagation(); list.hidden = true; if (l !== o.loom) go(l, 'next'); }},
        el('span', {class: 'k', text: loomQ(l, o.date)}), el('span', {class: 's', text: !ran ? `no run on ${day}` : (f != null ? `${f} ${trM(o.metric, true).unit}` : '') + short}));
    });
    const other = el('button', {type: 'button', class: 'lsother', text: 'Another loom or head group…', onclick: (e) => {
      e.stopPropagation();
      const sr = trSearch({kind: 'loom', loom: o.loom}, true, (ns) => { list.hidden = true; o.pick(ns); });
      other.replaceWith(sr); const q = sr.querySelector('input'); if (q) { q.value = ''; q.focus(); }
    }});
    list.replaceChildren(mLabel && S.looms.length ? el('div', {class: 'note', text: `${mLabel} on ${day}`}) : null, ...(g ? rows : []), other);
  };
  const pick = el('button', {type: 'button', class: 'lspick', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', text: o.where === 'dash' ? `Loom ${o.loom}` : `${loomQ(o.loom, o.date)} ▾`, 'aria-label': o.where === 'dash' ? `${loomQ(o.loom, o.date)}: pick another loom` : null,
    title: 'The looms of this head group, and the search for another', onclick: (e) => {
      e.stopPropagation(); const show = list.hidden; if (show) fillList(); list.hidden = !show; pick.setAttribute('aria-expanded', show ? 'true' : 'false');
    }});
  const lsp = el('div', {class: 'lsp'}, o.where === 'dash' ? (pick.append(el('i', {'aria-hidden': 'true', text: '▾'})), el('h1', {id: 'ld-t'}, pick)) : pick, list);
  lsp.addEventListener('focusout', (e) => { if (!list.hidden && !(e.relatedTarget && lsp.contains(e.relatedTarget))) setTimeout(() => { if (!lsp.contains(document.activeElement)) { list.hidden = true; pick.setAttribute('aria-expanded', 'false'); } }, 200); });
  list.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); list.hidden = true; pick.setAttribute('aria-expanded', 'false'); pick.focus(); } });
  if (o.where === 'dash') return {state, btn, lsp, text: bits.filter(Boolean).join(' · ')};
  const bar = el('div', {class: 'lstep', role: 'group', 'aria-label': `Step through the looms of ${hgName || 'this head group'}`},
    el('div', {class: 'lsctl'}, btn('prev'), lsp, btn('next')), el('span', {class: 'note', text: bits.filter(Boolean).join(' · ')}));
  if (o.where === 'card') (o.root || bar).addEventListener('keydown', (e) => lsKey(e, state));   // the whole Trend card
  return bar;
}

// WD chain LD (Divyam, 24 Dec 2026): a loom number opens the loom dashboard (app/loomdash.js), a full-screen page, in place of the half sheet it had here.
// Round L1: ctx = {hg, w, looms} when opened from one head group's list (its stepper walks that list).
function openLoom(loom, date, ctx) { if (!ctx) ctx = hgfCtx(); ldOpen(loom, date, ctx); }
// Round L1 push 2 (design 4.2 rule 9): a loom opened from a card filtered to a head group steps through that head group, in
// the card's order: the looms the card shows, top to bottom ([data-loom] on its links and bar labels), read at the click.
let HGF_TAP = null;
const HGF_TABS = ['actions', 'cfm', 'erpm', 'pressure', 'utilisation', 'warp', 'data', 'costing', 'realisation'];   // the tabs with a loom-wise card
document.addEventListener('click', (e) => { HGF_TAP = {n: e.target, t: Date.now()}; }, true);
function hgfCtx() {
  const f = typeof hgf === 'function' ? hgf() : null, tp = HGF_TAP;
  if (!f || !tp || Date.now() - tp.t > 1500 || !tp.n || !tp.n.closest) return null;
  const c = tp.n.closest('#main .card');
  if (!c || !c.querySelector('.hgf[data-on]')) return null;
  const looms = [];
  for (const a of c.querySelectorAll('[data-loom]')) { if (a.closest('[hidden]')) continue; const l = +a.dataset.loom; if (a.dataset.loom !== '' && isFinite(l) && !looms.includes(l)) looms.push(l); }
  return looms.length ? {hg: f.hg, w: f.w, looms} : null;
}
// A step replaces the top of the panel's stack, so Back returns to where the panel was opened from (Call 3).
function loomStepGo(view, dir) { STACK[STACK.length - 1] = view; drawPanel(); lsRefocus(panelEl(), dir); }
// BM chain BM3 (22 Dec 2026; beam balance design 5.6): the beams this loom has had, newest first (calc.js beamLives). No money: every role.
// → {note, body} for the loom dashboard's Beams and changeovers (it had its own card on the half sheet); a beam that brought another quality than the one before it is marked
function loomBeams(loom) {
  const V = beamLives(D), G = V.ok ? (V.by[loom] || []).slice().reverse() : [], wh = (p) => `${dfmt(p.day)}, shift ${p.sh}`;
  const qOf = (b) => [...new Set(b.xs.length ? b.xs.map((x) => x.hg).filter(Boolean) : b.hgs)], chgd = (b, i) => { const p = G[i + 1] && qOf(G[i + 1]), q = qOf(b); return !!(p && p.length && q.length && q[0] !== p[p.length - 1]); };
  if (!G.length) return {note: null, body: [el('div', {class: 'empty', text: V.ok ? 'This loom is not in the beam balance files. Next: check the monitor\'s sheet for it.' : `No beam balance file read yet. Next: ${beamSave()}.`})]};
  return {note: `${G.length} since ${dfmt(V.from)}, newest first`, body: [
    actTable('loombeams', ['Beam', 'Quality', 'On', 'Off', ['Woven', 'm'], ['Change', 'h'], ['Warp breaks', 'a day']],
      G.map((b, i) => [[el('span', {}, b.no || 'no number', b.same ? el('div', {class: 'note', text: 'number not changed'}) : null), el('span', {}, (b.xs.some((x) => x.hg) ? [...new Set(b.xs.map((x) => x.hg).filter(Boolean))] : b.hgs.length ? b.hgs : ['—']).map((h) => h === 'Unassigned' ? 'no head group' : h).join(', then ').replace(/^—$/, 'not known'), chgd(b, i) ? el('span', {class: 'pill warn ldqc', text: 'quality changed'}) : null), b.on ? wh(b.on) : `before ${dfmt(V.from)}`, b.off ? wh(b.off) : 'on now',
        b.m == null ? '—' : f0(b.m), b.h != null ? f1(b.h) : '—', b.rate != null ? brkDayC(b.rate, b.warp, b.k) : '—'], [b.no, b.hg || '', b.on ? b.on.day + b.on.sh : '', b.off ? b.off.day + b.off.sh : '9', b.m, b.h, brkPd(b.rate, b.k)]]), [4, 5, 6]),
    el('p', {class: 'note', text: `A beam is told by the day it went on, not by its number. Change = the hours the loom stood before it wove on this beam. Woven${G.some((b) => !b.on) ? `: for the beam on before ${dfmt(V.from)}, only since then` : ' = the metres on this beam'}. "—" = not known, never 0.${G.some((b) => b.pg) ? ' ' + beamGapNote() : ''} Next: Warp breaks, Beam history compares each with its quality.`})]};
}
// B chain WT (21 Dec 2026; design 2026-12-21_warp-type-analysis-design.md section 2.2): the line "Warp: <warp yarn> · <warp
// type>" for a head group's or a loom's loom-days (each on its own day's link); a warp that changes inside them: each, the
// later ones "from <date>"; Not known: the reason and its Next. Every role (names and types, no money).
function wtLine(recs) {
  if (!D || !Array.isArray(D.warp_links) || !recs || !recs.length) return null;
  const seen = new Map();
  for (const x of recs.slice().sort((a, b) => a.date.localeCompare(b.date))) { const t = wtOf(x, x.date), k = t.type + '|' + (t.yarn_key || t.why); if (!seen.has(k)) seen.set(k, {t, d: x.date}); }
  const one = (t) => t.type === 'unknown' ? `not known (${wtWhy(t.why)})${wtNext(t.why) ? `. Next: ${wtNext(t.why)}` : ''}` : `${t.yarn_name} · ${wtName(t.type)}`;
  const parts = [...seen.values()].map((o, i) => (i ? `from ${dfmt(o.d)}: ` : '') + one(o.t));
  // Round GL2 (guessed links design 3.5): a warp from an open guessed link carries the tag (every role: no money)
  const G = typeof fxGuessTag === 'function' && [...seen.values()].some((o) => o.t.guess) ? fxGuessTag(wtOfRecs(recs, D.warp_links), {warp: true}) : null;
  return el('p', {class: 'note wtline'}, `Warp: ${parts.join('; ')}`, G ? ' ' : null, G);
}
// Head group: benchmark, best and target, plus every loom that ran it on the day.
function openHg(hg, w, date) {
  if (!w) {
    const ws = [...new Set([...(D.loomdays || []).filter((x) => x.hg === hg && x.date === date).map((x) => String(x.width)), ...(D.benchmarks || []).filter((b) => b.hg === hg).map((b) => String(b.width))])];
    w = ws.includes(W) ? W : ws[0] || '190';
  }
  if ((npIs() || NP_MENU) && !(dlg && dlg.open) && !LD && npQuals().of.has(key(String(w), hg))) { npGo(npQAddr(String(w), hg)); const P = npP(npPer()); if (date && date !== D.latest && npChDays(P).includes(date)) { NP_DAY = {k: npDayKey(P), d: date}; render(); } return; }   // MB11: on a new page, its own page, on the day the name was tapped on
  pushView(() => hgView(hg, String(w), date));
}
// A quality on one day, for its sheet and for its page (MB11): L = its loom-days, sum = every figure against its benchmark, best and target, looms = the looms that ran it
function hgDay(hg, w, date) {
  const L = (D.loomdays || []).filter((x) => x.date === date && String(x.width) === w && x.hg === hg && x.run > 0);
  const L60 = L.filter((x) => x.run >= MIN_RUN());
  // CQ2: the panel's day on the basis picked on Quality (Running only by default); its rupees stay As run
  const G = cqAgg(D, L60, cqBasis()), A = G.A, A0 = agg(L60), LB = cqBasis() === 'run' ? L.map((x) => cqRec(D, x) || x) : L, ot = G.out ? [cqOutTxt(G.out) ? `Taken out: ${cqOutTxt(G.out)}.` : '', cqNcTxt(G.out) ? cqNcTxt(G.out).replace(/^n/, 'N') + '.' : ''].filter(Boolean).join(' ') : '';
  return {L, sum: () => card('Benchmark, best and target', `Day figures from looms that ran at least ${MIN_RUN()} min on ${dfmt(date)} · ${cqName()}`, benchSummary(w, hg, A, `${dfmt(date)}, all looms`, {date, A0}),
      G.low && L60.length ? el('p', {class: 'note', text: `${cqLowTxt(G.h)}, so no figure for the day on Running only. Next: pick As run on Quality, or another day.`}) : null, ot ? el('p', {class: 'note', text: ot}) : null),
    looms: () => card(`Looms running ${hg} on ${dfmt(date)} · ${new Set(L.map((x) => x.loom)).size}`, `Each loom against the head group benchmark, best and target · ${cqName()}${cqBasis() === 'run' ? ' (a loom that ran only in a changeover shift: As run)' : ''}`,
      L.length ? loomTable(LB, {range: true, ctx: {hg, w}}) : el('div', {class: 'empty', text: 'No loom ran this quality on this day. Next: pick another day with the date chip at the top of the page.'}),
      L.length ? el('div', {class: 'legend'}, el('span', {class: 'lg'}, legendShape('bar'), 'this loom'), el('span', {class: 'lg'}, legendShape('tick'), 'benchmark'), el('span', {class: 'lg'}, legendShape('circle'), 'best'), el('span', {class: 'lg'}, legendShape('diamond'), 'target'),
        el('span', {text: 'Point at a bar for the figures; ▼ / ▲ = short of or over the benchmark or target. Next: open a loom for its readings.'})) : null)};
}
function hgView(hg, w, date) {
  const H = hgDay(hg, w, date), L = H.L;
  const other = (D.benchmarks || []).filter((b) => b.hg === hg && String(b.width) !== w).map((b) => String(b.width));
  // B chain WT: the warp over the panel's 7 days (its trend's), so a link change inside them shows with its date
  const d7 = (D.complete_days || []).filter((d) => d <= date).slice(-7), wl = wtLine((D.loomdays || []).filter((x) => d7.includes(x.date) && String(x.width) === w && x.hg === hg && x.run > 0));
  // Round GL2 (guessed links design 3.4): the head group's fabric while it rests on an open sure guess, "<fabric> (guessed)"
  const gl = typeof fxGuessOfSlot === 'function' && hg !== 'Unassigned' ? fxGuessOfSlot('hg:' + ((L[0] || {}).hg0 || hg), w) : null;
  const gp = gl ? el('p', {class: 'note'}, `Fabric: ${fxGuessFab(gl)} from ${dfmt(gl.first_day)} `, el('span', {class: 'gtag', text: 'guessed'}), `. ${fxGuessNext()}`) : null;
  return {title: hg, sub: `${w} cm · ${dfmt(date)}`, body: [wl, gp,
    el('div', {class: 'toolbar', style: 'margin:0'}, benchTag(bench(w, hg)),
      other.map((ow) => el('button', {class: 'ghost', type: 'button', text: `Same quality on ${ow} cm`, onclick: () => openHg(hg, ow, date)})),
      el('button', {class: 'link', type: 'button', text: NP_MENU ? 'Open its page ›' : 'Open in Benchmarks tab ›', onclick: () => { BQ = key(w, hg); closePanel(); if (NP_MENU) npGo(npQAddr(w, hg)); else setTab('benchmarks'); }}),
      // Round L1 (rule 10): set the tab's head group filter to this head group, on a tab with loom-wise cards
      HGF_TABS.includes(TAB) ? el('button', {class: 'link', type: 'button', text: `Show only this head group on ${TITLES[TAB] || TAB} ›`, onclick: () => { closePanel(); hgfSet(hg, w); }}) : null),
    H.sum(),
    typeof fxHgEarnBlock === 'function' ? fxHgEarnBlock(hg, w, date) : null,   // MB4: Admin and Owner only
    typeof fxHgFoldBlock === 'function' ? fxHgFoldBlock(hg, w, date) : null,   // Round A8 (scope item 2): owner only
    H.looms(),
    hg !== 'Unassigned' ? panelTrend({kind: 'hg', w, hg}) : null]};
}
// openGuide lives in app/guide.js

