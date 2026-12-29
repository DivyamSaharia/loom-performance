// W2 Looms · app/visuals.js — Comparison visuals: heat grids, sparklines, ranked bars,
// stacked bars (with a legend that highlights a layer) and the small range bars on Targets.
// Every SVG chart here is drawn at the pixel width it is shown at and carries __redraw, so fitCharts (nav.js) redraws it
// when its box changes width and its text stays at its real size (11 px) on a phone. Sparklines and range bars have no text
// and scale with their box. Colours come from the app's CSS variables and the CC series list.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// First width to draw at, before fitCharts measures the real box (a frame later).
const estW = () => { const vw = document.documentElement.clientWidth || 1000; return Math.max(300, Math.min(1000, vw - (vw >= 1024 ? 330 : 64))); };
// Wrap a chart builder: draw at w, remember how to redraw, keep a minimum width (below it the box scrolls sideways).
function fitted(build, min) {
  const mk = (W) => { const s = build(W); s.__w = W; s.__min = min || 260; s.__redraw = (w) => mk(w); return s; };
  return el('div', {class: 'tablebox vis'}, mk(Math.max(min || 260, estW())));
}
const svgRoot = (W, H, aria) => svgEl('svg', {width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria || 'Chart', style: 'display:block;max-width:none'});
const tx = (attrs, text, style) => { const t = svgEl('text', {...attrs, style: style || 'fill:var(--muted);font-size:11px'}); t.textContent = text; return t; };
const tip = (node, text) => { const t = svgEl('title'); t.textContent = text; node.append(t); return node; };
// K chain R2 (6.1): a bar row of one loom (r.loom) gets its quality in brackets in its hover text (o.qFrom / o.qTo: the
// chart's period; else the day shown).
const lqTip = (r, t, o) => r && r.loom != null && typeof loomTipQ === 'function' ? loomTipQ(t, r.loom, o && o.qFrom, o && o.qTo) : t;
// Round WD1 (Divyam, 24 Dec 2026; spec section 7): the bar label of one loom carries its quality too, whatever the card gives: "Loom 8 · Rangila Twill 54"
// on one line, or on a phone the quality as a second small line. barLab(rows, o, W): {rowH, dy (the bar's drop in a taller row), L (the label column's
// width), lab(r): [first line, second line or null]}. A label that gives the quality itself ("Loom 8 · Rangila Twill 54 · 190", "B-18 · loom 8 · …") is split the same way,
// and so is a job of more than one loom that names its quality (r.gq, MB5).
const loomQ0 = (loom, from, to) => typeof loomQTxt === 'function' ? loomQTxt(loom, from, to).replace(/^ \((.*)\)$/, '$1') : '';
const clipMid = (s, n) => { s = String(s); if (s.length <= n) return s; const t = (s.match(/ [^ ]{1,6}$/) || [s.slice(-4)])[0], h = Math.max(2, n - t.length - 1); return s.slice(0, h).trimEnd() + '…' + t; };   // a cut name keeps its end
// a quality with a part after it that is not its width (a beam's warp type): that part goes first when the room is short
const fitQ = (t, n) => { if (t.length <= n) return t; const two = t.match(/^(.+?) \/ .+?(?: \+(\d+))?$/); if (two) return fitQ(`${two[1]} +${1 + +(two[2] || 0)}`, n);   // two qualities: the first, then +1
  const m = t.match(/^(.*) · (?!190|280)[^·]+$/); return m ? fitQ(m[1], n) : clipMid(t, n); };
function barLab(rows, o, W) {
  const q = new Map(), head = new Map();
  for (const r of rows) { const m = r.loom != null ? String(r.label).match(/^(.*?\bloom \d+)(?: · (.+))?$/i) : r.gq ? String(r.label).match(/^([^·]+?) · (.+)$/) : null; if (!m) continue; const t = m[2] || loomQ0(r.loom, o.qFrom, o.qTo); if (t) { q.set(r, t); head.set(r, m[1]); } }
  // on a phone " · 190 + 280" would leave no room for the name: the width goes on the second line, on every row of that chart
  if (W < 480 && rows.some((r) => / · 190 \+ 280$/.test(String(r.label)))) for (const r of rows) { const m = !q.has(r) && String(r.label).match(/^(.*) · (190|280|190 \+ 280)$/); if (m) { q.set(r, m[2] + ' cm'); head.set(r, m[1]); } }
  const two = q.size > 0 && W < 480, one = q.size > 0 && !two;
  const longest = one ? Math.max(...[...q].map(([r, t]) => head.get(r).length + 3 + t.length)) : 0;
  let L = Math.round(one ? Math.max(64, Math.min(Math.max(longest * 6.3 + 10, o.labelW || 0), 290, W * 0.4)) : two ? Math.max(96, W * 0.38) : Math.max(64, Math.min(o.labelW || 170, W * (o.labelShare || (W < 480 ? 0.38 : 0.32)))));
  const sn = q.size > 0 && rows.some((r) => r.since);
  if (one && sn) L = Math.min(Math.max(L, Math.round(Math.max(...rows.map((r) => String(r.since || '').length)) * 5.3 + 12)), 290);
  const chars = Math.floor((L - 8) / 6.3);
  // WD3 (spec 6a): on Since beam changeover a loom's row says since when (r.since: "since 19 Dec, 5 days", r.sdays): a second small line on a laptop, "Loom 27 · 5 d" on a phone
  if (sn) return {L, rowH: 36, dy: 6, lab: (r) => !q.has(r) ? [clip(r.label, chars), r.since || null] : two ? [clip(`${head.get(r)}${r.sdays ? ` · ${r.sdays} d` : ''}`, chars), fitQ(q.get(r), Math.floor((L - 8) / 5.6))]
    : [`${head.get(r)} · ${fitQ(q.get(r), Math.max(6, chars - head.get(r).length - 3))}`, r.since || null]};
  return {L, rowH: two ? 36 : 24, dy: two ? 6 : 0,
    lab: (r) => !q.has(r) ? [clip(r.label, chars), null] : two ? [clip(head.get(r), chars), fitQ(q.get(r), Math.floor((L - 8) / 5.6))] : [`${head.get(r)} · ${fitQ(q.get(r), Math.max(6, chars - head.get(r).length - 3))}`, null]};
}
// The label drawn: one <text>, the second line a small tspan under the first
function barLabText(r, i, y, L, B) {
  const [a, b] = B.lab(r);
  const t = tx({x: L - 8, y: b ? y + 9 : y + 16, 'text-anchor': 'end', class: r.onClick ? 'lkt' : null, 'data-loom': r.loom != null ? String(r.loom) : null}, a, 'fill:var(--ink);font-size:11.5px');   // Round L1: r.loom, read by a filtered card's stepper (hgfCtx)
  if (b) { const s = svgEl('tspan', {x: L - 8, dy: 13, style: 'fill:var(--muted);font-size:10px'}); s.textContent = ' ' + b; t.append(s); }
  if (r.onClick) t.addEventListener('click', r.onClick);
  return t;
}
// Clip a label to about n characters so it never runs into the plot.
// Round C1 (audit #6): a label that ends in its loom width (" · 190", " · 280 cm", WD1 " · 190 + 280") keeps it and cuts the name instead, so two
// widths of one quality stay apart on a phone.
const clip = (s, n) => {
  s = String(s); if (s.length <= n) return s;
  const m = s.match(/ · (190|280|190 \+ 280)( cm)?$/);
  if (m && n - m[0].length >= 4) return s.slice(0, n - m[0].length - 1).trimEnd() + '…' + m[0];
  return s.slice(0, Math.max(1, n - 1)) + '…';
};

// Round V1 (Divyam, 30 Nov 2026): Group by quality on a loom-wise bar chart. gbqLay(rows, o): rows with a loom (r.loom or
// r.x.loom) go under a band per quality (name · loom count · the figure of r.v: total when o.gqRule is 'sum', else average),
// each quality's looms in the chart's own order, the qualities in the order of their figure in the chart's sort direction
// (o.gqId, o.gqDef: the chart's sort key and default). Returns {rows, slot, bands}: slot[i] is row i's line (a band takes a
// line), bands [{slot, text}]. With the switch off, or any row not a loom, it returns the rows as they came. A row that is a
// job of more than one loom gives its quality itself (r.gq, MB5); o.gqOf: what a row is, for the count beside the quality's name.
function gbqLay(rows, o) {
  const none = {rows, slot: rows.map((r, i) => i), bands: []};
  if (typeof gbq !== 'function' || !gbq() || rows.length < 2 || !rows.every((r) => r.gq || (r.loom != null) || (r.x && r.x.loom != null))) return none;
  const loomOf = (r) => r.loom != null ? r.loom : r.x.loom, st = (o.gqId && sortGet('c:' + o.gqId)) || o.gqDef || null;
  const dir = st && st.b && st.b !== 'none' ? (st.d === 'a' ? 'a' : 'd') : null, rule = o.gqRule === 'sum' ? 'sum' : 'avg', nf = o.fmt || ((v) => String(+v.toFixed(2)));
  const G = gbqGroups(rows, (r) => r.gq ? r.gq : r.x && r.x.per ? `${r.x.hg} · ${r.x.width}` : gbqQualOf(D.loomdays, loomOf(r), D.latest), (r) => r.v, rule, dir);
  const out = [], slot = [], bands = [];
  for (const g of G) {
    bands.push({slot: out.length + bands.length, text: `${g.name} · ${g.n} ${o.gqOf || 'loom'}${g.n === 1 ? '' : 's'}${g.fig == null ? '' : ` · ${rule === 'sum' ? 'total' : 'average'} ${nf(g.fig)}`}`});
    for (const r of g.rows) { slot.push(out.length + bands.length); out.push(r); }
  }
  return {rows: out, slot, bands};
}
// the band's text, drawn into an svg at line y (px)
function gbqBand(svg, b, y, x0, x1) {
  svg.append(svgEl('line', {x1: x0, x2: x1, y1: y + 21, y2: y + 21, style: 'stroke:var(--line);stroke-width:1'}));
  svg.append(tx({x: x0, y: y + 15, 'text-anchor': 'start', class: 'gbqband'}, b.text, 'fill:var(--ink);font-size:11.5px;font-weight:700'));
}

// ---------------------------------------------------------------- heat grid (HTML)
// cols: [{label, unit}]; rows: [{label (node), hg, cells: [{text, level 0–1, tone 'bad'|'good', none (why grey), title, onClick}]}]
function heatTable(cols, rows, o = {}) {
  const t = el('table', {class: 'heat'});
  t.append(el('thead', {}, el('tr', {}, el('th', {scope: 'col', text: o.first || ''}), cols.map((c) => el('th', {scope: 'col', class: 'num', 'data-sm': c.sm || null}, c.label, c.unit ? el('span', {class: 'unit', text: c.unit}) : null)))));
  const tb = el('tbody');
  for (const r of rows) {
    tb.append(el('tr', {'data-hg': r.hg || null}, el('td', {}, r.label), r.cells.map((c) => {
      // Round A2 (Divyam, 24 Nov 2026): pointing at a cell shows its note at once (htip below), not the browser's slow title
      if (!c || c.none) return el('td', {class: 'hc none', 'data-htip': c && (c.tip || c.title) || (c && c.none) || 'No figure'}, el('span', {text: c && c.none ? c.none : '—'}), c && c.tag ? c.tag : null);
      const a = Math.round(10 + 50 * Math.max(0, Math.min(1, c.level || 0)));
      const col = c.tone === 'good' ? 'var(--good)' : c.tone === 'bad' ? 'var(--bad)' : 'var(--muted)';
      const tip = c.tip || c.title || null;
      const inner = c.onClick ? el('button', {type: 'button', class: 'hcb', 'data-htip': tip, 'aria-label': tip ? `${c.text}. ${tip.replace(/\n/g, '. ')}` : null, onclick: c.onClick, text: c.text}) : el('span', {'data-htip': tip, text: c.text});
      // CQ4: c.sub, a second line (the figure at the reference under the actual one); the cell then sorts on c.v
      return el('td', {class: 'hc', 'data-sort': c.sub && ok(c.v) ? String(c.v) : null, style: `background:color-mix(in srgb, ${col} ${a}%, transparent)`}, inner, c.sub ? [].concat(c.sub).map((t) => el('div', {class: 'hcs', text: t})) : null, c.tag || null);   // Round GL2: c.tag, the "guessed" tag
    })));
  }
  t.append(tb);
  return el('div', {class: 'heatbox'}, t);
}
// Round A2 (Divyam, 24 Nov 2026): the note for whatever carries data-htip (the heat grids' cells), shown at once on pointing
// at it with a mouse or moving to it with the keyboard; one box for the page, fixed to the screen, so a table that scrolls
// sideways does not clip it. A touch screen cannot point: a tap does what it always did (opens the head group).
let HTIP = null;
function htipShow(t) {
  const txt = t.dataset.htip; if (!txt) return;
  if (!HTIP) { HTIP = el('div', {class: 'htip', role: 'tooltip', id: 'htip'}); document.body.append(HTIP); }
  HTIP.textContent = txt; HTIP.hidden = false;
  const r = t.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
  HTIP.style.maxWidth = w + 'px'; HTIP.style.left = '0px'; HTIP.style.top = '0px';
  const b = HTIP.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2));
  const top = r.bottom + 6 + b.height <= window.innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - b.height);
  HTIP.style.left = Math.round(left) + 'px'; HTIP.style.top = Math.round(top) + 'px';
}
function htipHide() { if (HTIP) HTIP.hidden = true; }
document.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const t = e.target.closest && e.target.closest('[data-htip]'); if (t) htipShow(t); });
document.addEventListener('pointerout', (e) => { const t = e.target.closest && e.target.closest('[data-htip]'); if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) htipHide(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-htip]'); if (t && t.matches(':focus-visible')) htipShow(t); else htipHide(); });
document.addEventListener('focusout', htipHide);
window.addEventListener('scroll', htipHide, {passive: true});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') htipHide(); });
// The colour key under a heat grid.
// Round C1 (audit #5): bands = true lists the five fixed steps of the gap's size (calc.js heatBands, the Settings tab's gap_bands_pct), each in red and green.
function heatKey(text, seq, noneText, bands) {
  const sw = (col, a) => el('i', {style: `background:color-mix(in srgb, ${col} ${a}%, transparent)`});
  const al = (lv) => Math.round(10 + 50 * lv);   // the same strength heatTable draws
  return el('div', {class: 'legend heatkey'},
    seq ? el('span', {class: 'lg'}, sw('var(--bad)', 10), sw('var(--bad)', 35), sw('var(--bad)', 60), 'higher share, stronger red')
      : [el('span', {class: 'lg'}, sw('var(--good)', 60), sw('var(--good)', 25), 'better than the reference'), el('span', {class: 'lg'}, sw('var(--bad)', 25), sw('var(--bad)', 60), 'worse')],
    el('span', {class: 'lg'}, el('i', {class: 'hnone'}), noneText || 'grey: no reference'), text ? el('span', {text}) : null,
    bands ? el('div', {class: 'hbands'}, el('span', {text: 'Colour steps by the gap\'s size:'}),
      heatBandTxt().map((t, i) => el('span', {class: 'lg'}, sw('var(--good)', al(HEAT_LV[i])), sw('var(--bad)', al(HEAT_LV[i])), t))) : null);
}

// ---------------------------------------------------------------- sparkline (no text; scales with its box)
// vals in day order; the last point is marked. title: the hover text (the days and values).
const SPARK_MIN = 0.03;
function spark(vals, o = {}) {
  const v = vals.map((x) => ok(x) ? x : null), pts = v.map((x, i) => x == null ? null : [i, x]).filter(Boolean);
  const s = svgEl('svg', {class: 'spark', viewBox: '0 0 100 28', preserveAspectRatio: 'none', role: 'img', 'aria-label': o.aria || '7-day trend'});
  if (pts.length < 2) { s.classList.add('flat'); return s; }
  // Round C1 (audit #18): the line's range is at least ±3% of its middle value, so a flat week draws flat, not as a cliff
  let lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
  const mid = (hi + lo) / 2, half = Math.max((hi - lo) / 2, SPARK_MIN * Math.abs(mid)), n = v.length;
  if (half > 0) { lo = mid - half; hi = mid + half; }
  const X = (i) => 3 + 94 * i / Math.max(1, n - 1), Y = (x) => hi - lo < 1e-12 ? 14 : 24 - 20 * (x - lo) / (hi - lo);
  s.append(svgEl('polyline', {points: pts.map((p) => X(p[0]).toFixed(2) + ',' + Y(p[1]).toFixed(2)).join(' '), fill: 'none', 'vector-effect': 'non-scaling-stroke', style: 'stroke:var(--muted);stroke-width:1.6;stroke-linejoin:round'}));
  const L = pts[pts.length - 1];
  s.append(svgEl('line', {x1: X(L[0]), x2: X(L[0]), y1: Y(L[1]), y2: Y(L[1]), 'vector-effect': 'non-scaling-stroke', style: `stroke:${o.color || 'var(--series)'};stroke-width:6;stroke-linecap:round`}));
  if (o.title) tip(s, o.title);
  return s;
}

// Audit 20 Dec 2026: how many gridlines apart the labels of a bar chart's value axis sit, so two never touch: the widest
// label (6.3 px a character) plus 10 px against the gap between two gridlines; 1 = every gridline labelled.
const tickEvery = (labels, gap) => Math.max(1, Math.ceil((Math.max(1, ...labels.map((s) => String(s).length)) * 6.3 + 10) / Math.max(1, Math.abs(gap))));

// ---------------------------------------------------------------- ranked bars (horizontal, from zero)
// rows: {label, v, tol (a tick at this row's tolerance; the part past it is drawn strong), color, text, title, onClick}
// (B chain WT: hollow, the bar outlined in its colour rather than filled)
// o: {aria, fmt, axis (unit under the axis), ref: {v, label} (one line across every row), labelW}
// WD2: a row that opens something under its chart (r.sel true = open, false = closed): marked while open, and reached by keyboard and by its label too
function hsel(r, hit, lab, band, svg) {
  if (r.sel) svg.insertBefore(band, svg.firstChild);
  for (const [k, v] of Object.entries({tabindex: '0', role: 'button', 'aria-expanded': r.sel ? 'true' : 'false', 'aria-label': r.say || r.label})) hit.setAttribute(k, v);
  hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.onClick(e); } });
  lab.style.cursor = 'pointer'; lab.addEventListener('click', r.onClick);
}
function hbars0(rows0, o = {}) {
  const fmt = o.fmt || pn, G = gbqLay(rows0, {...o, gqId: o.sortId || o.aria || 'hbars', gqDef: {b: 'val', d: o.sortDir || 'd'}, fmt}), rows = G.rows;   // Round V1
  const tq = (r, t) => lqTip(r, t, o);   // K chain R2 (6.1): the quality in brackets in a loom row's hover text, never on its label
  return fitted((W) => {
    const LB = barLab(rows, o, W), {rowH, dy, L} = LB, R = (W < 420 ? 52 : 70) + (o.wideText ? 44 : 0), T = o.ref ? 20 : 6, B = 32;   // Round C2a: o.wideText leaves room for a two-part value
    const H = T + B + (rows.length + G.bands.length) * rowH, hiV = Math.max(...rows.map((r) => Math.max(r.v || 0, r.tol || 0, r.tick || 0)), o.ref && ok(o.ref.v) ? o.ref.v : 0, 1e-9);
    const [, b, ticks] = niceRange(0, hiV);
    const x = (v) => L + (W - L - R) * Math.max(0, v) / (b || 1);
    const svg = svgRoot(W, H, o.aria);
    const tl = axisLabels(ticks), ev = tickEvery(tl, ticks.length > 1 ? x(ticks[1]) - x(ticks[0]) : 1e9);   // audit 20 Dec 2026: one form for the labels; on a narrow chart every 2nd or 3rd label, the gridlines all stay
    ticks.forEach((t, k) => { svg.append(svgEl('line', {x1: x(t), x2: x(t), y1: T - 4, y2: H - B, style: 'stroke:var(--line);stroke-width:1'})); if (!(k % ev)) svg.append(tx({x: x(t), y: H - B + 14, 'text-anchor': 'middle', class: 'xtick'}, tl[k])); });
    if (o.axis) svg.append(tx({x: L + (W - L - R) / 2, y: H - 3, 'text-anchor': 'middle'}, o.axis));
    for (const bd of G.bands) gbqBand(svg, bd, T + bd.slot * rowH, 6, W - R);
    rows.forEach((r, i) => {
      const y = T + G.slot[i] * rowH + dy, v = Math.max(0, r.v || 0), col = r.color || 'var(--bar)';
      const lt = barLabText(r, i, y, L, LB);
      tip(lt, tq(r, r.title || r.label)); svg.append(lt);
      if (r.segs) {   // Round C2a (audit #31): the bar in parts, left to right (e.g. day and night metres); each part its own hover text
        let run = 0;
        for (const g of r.segs) { const gv = Math.max(0, g.v || 0); if (!gv) continue;
          svg.append(tip(svgEl('rect', {x: x(run), y: y + 6, width: Math.max(1, x(run + gv) - x(run)), height: 12, rx: 2, class: 'hseg', style: `fill:${g.color || col};${g.op ? `opacity:${g.op}` : ''}`}), tq(r, `${r.title || r.label} · ${g.name}: ${fmt(gv)}`))); run += gv; }
      } else if (ok(r.tol) && r.tol > 0) {
        // Round C3 (audit #13, #47): r.past = the colour past the line (the bar up to it full strength in its own colour)
        svg.append(svgEl('rect', {x: x(0), y: y + 6, width: Math.max(0, x(Math.min(v, r.tol)) - x(0)), height: 12, rx: 2, class: r.past ? 'hpre' : null, style: r.hollow ? `fill:transparent;stroke:${col};stroke-width:1.6;stroke-opacity:.5` : `fill:${col};${r.past ? '' : 'opacity:.35'}`}));
        if (v > r.tol) svg.append(svgEl('rect', {x: x(r.tol), y: y + 6, width: Math.max(1, x(v) - x(r.tol)), height: 12, rx: 2, class: r.past ? 'hpast' : null, style: r.hollow ? `fill:transparent;stroke:${r.past || col};stroke-width:1.6` : `fill:${r.past || col}`}));
        if (!r.notol) svg.append(svgEl('rect', {x: x(r.tol) - 1, y: y + 2, width: 2, height: 20, style: 'fill:var(--barline)'}));
      } else svg.append(svgEl('rect', {x: x(0), y: y + 6, width: Math.max(1, x(v) - x(0)), height: 12, rx: 2, style: r.hollow ? `fill:transparent;stroke:${col};stroke-width:1.6` : `fill:${col}`}));
      if (ok(r.tick)) svg.append(svgEl('rect', {x: x(r.tick) - 1, y: y + 2, width: 2, height: 20, class: 'htick', style: 'fill:var(--barline)'}));   // Round C3 (#47): a reference tick
      const hit = svgEl('rect', {x: L, y: y - dy, width: W - L - R, height: rowH, style: `fill:transparent;${r.onClick ? 'cursor:pointer' : ''}`});
      tip(hit, tq(r, r.title || `${r.label}: ${fmt(r.v)}`)); if (r.onClick) hit.addEventListener('click', r.onClick); svg.append(hit);
      if (r.sel != null) hsel(r, hit, lt, svgEl('rect', {x: 0, y: y - dy, width: W, height: rowH, rx: 4, class: 'hsel', style: 'fill:var(--soft)'}), svg);
      const te = Math.max(v, r.notol ? 0 : r.tol || 0, r.tick || 0);
      svg.append(tx({x: Math.min(W - 2, x(te) + 6), y: y + 16, 'text-anchor': x(te) + 6 > W - R + 30 ? 'end' : 'start'}, r.text != null ? r.text : fmt(r.v), 'fill:var(--ink);font-size:11px;font-weight:600'));
    });
    if (o.ref && ok(o.ref.v)) {
      svg.append(svgEl('line', {x1: x(o.ref.v), x2: x(o.ref.v), y1: T - 6, y2: H - B, style: 'stroke:var(--muted);stroke-width:1.4;stroke-dasharray:5 4'}));
      svg.append(tx({x: x(o.ref.v), y: 11, 'text-anchor': x(o.ref.v) > W - 90 ? 'end' : 'middle'}, o.ref.label, 'fill:var(--muted);font-size:11px;font-weight:600'));
    }
    return svg;
  }, 300);
}

// ---------------------------------------------------------------- signed ranked bars (horizontal, either side of zero)
// Like hbars, for a figure that can be negative (profit per pick, R1 11 Nov 2026): bars grow right from zero when positive
// and left when negative, with one dashed reference line (the plant average). rows: {label, v, text, title, onClick, color};
// o: {aria, fmt, axis, ref: {v, label}, labelW}. Round A5 (25 Nov 2026): a row with split {cost, cover, over, short} (from
// fcRealLessFold, its cost known) is drawn in three parts: the cost covered (grey, 0 → the lower of v and cost), then green
// from the cost up to v, or red from v up to the cost. split {cost: null} = cost not known: the bar alone, faded.
// Round A7 (25 Nov 2026): a row's dia (a number) draws a hollow diamond there, the app's target mark (the target folded cost).
function signedBars0(rows, o = {}) {
  const fmt = o.fmt || pn, tq = (r, t) => lqTip(r, t, o);   // K chain R2 (6.1)
  return fitted((W) => {
    const LB = barLab(rows, o, W), {rowH, dy, L} = LB, R = (W < 420 ? 52 : 70) + (o.wideText ? 40 : 0), T = o.ref ? 20 : 6, B = 32;   // Round A5: o.wideText leaves room for a two-figure value
    const H = T + B + rows.length * rowH;
    const vs = rows.flatMap((r) => [r.v, r.split ? r.split.cost : null, r.dia, r.mk]).filter(ok).concat(o.ref && ok(o.ref.v) ? [o.ref.v] : []);
    const lo = Math.min(0, ...vs), hi = Math.max(0, ...vs, 1e-9);
    const [a, b, ticks] = niceRange(lo, hi);
    const x = (v) => L + (W - L - R) * (v - a) / ((b - a) || 1);
    const svg = svgRoot(W, H, o.aria);
    const seg = (y, v0, v1, fill, op) => svg.append(svgEl('rect', {x: Math.min(x(v0), x(v1)), y: y + 6, width: Math.max(1, Math.abs(x(v1) - x(v0))), height: 12, rx: 2, style: `fill:${fill}${op ? `;opacity:${op}` : ''}`}));
    const tl = axisLabels(ticks), z = ticks.findIndex((t) => Math.abs(t) < 1e-9), ev = tickEvery(tl, ticks.length > 1 ? x(ticks[1]) - x(ticks[0]) : 1e9);   // audit 20 Dec 2026: as hbars0; the labels kept count from 0, so 0 is always labelled
    ticks.forEach((t, k) => { svg.append(svgEl('line', {x1: x(t), x2: x(t), y1: T - 4, y2: H - B, style: `stroke:var(--line);stroke-width:${Math.abs(t) < 1e-9 ? 1.6 : 1}`})); if (!(Math.abs(k - Math.max(z, 0)) % ev)) svg.append(tx({x: x(t), y: H - B + 14, 'text-anchor': 'middle', class: 'xtick'}, tl[k])); });
    if (o.axis) svg.append(tx({x: L + (W - L - R) / 2, y: H - 3, 'text-anchor': 'middle'}, o.axis));
    rows.forEach((r, i) => {
      const y = T + i * rowH + dy, v = ok(r.v) ? r.v : 0, neg = v < 0, col = r.color || (neg ? 'var(--bad)' : 'var(--bar)');
      const lt = barLabText(r, i, y, L, LB);
      tip(lt, tq(r, r.title || r.label)); svg.append(lt);
      const sp = r.split, top = sp && ok(sp.cost) ? Math.max(v, sp.cost) : v;
      if (ok(r.v) && sp && ok(sp.cost)) {   // Round A5: cost covered, then what is left above it or how far the cost runs past
        if (sp.cover > 0) seg(y, 0, sp.cover, 'var(--muted-2)', 0.55);
        if (sp.over > 0) seg(y, sp.cost, v, 'var(--good)');
        if (sp.short > 0) seg(y, v, sp.cost, 'var(--bad)');
      } else if (ok(r.v)) seg(y, 0, v, col, sp ? 0.45 : 0);
      // Round V2 (item 4b): r.mk = a cost marker, a short upright bar in ink across the bar (the cost beside the realisation)
      if (ok(r.mk)) svg.append(svgEl('rect', {x: x(r.mk) - 1.5, y: y + 2, width: 3, height: 20, rx: 1, class: 'costmk', style: 'fill:var(--ink)'}));
      if (ok(r.dia)) { const cx = x(r.dia), cy = y + 12; svg.append(svgEl('path', {d: `M${cx} ${cy - 7}L${cx + 6} ${cy}L${cx} ${cy + 7}L${cx - 6} ${cy}Z`, style: 'fill:var(--panel);stroke:var(--barline);stroke-width:2'})); }
      const hit = svgEl('rect', {x: L, y: y - dy, width: W - L - R, height: rowH, style: `fill:transparent;${r.onClick ? 'cursor:pointer' : ''}`});
      tip(hit, tq(r, r.title || `${r.label}: ${fmt(r.v)}`)); if (r.onClick) hit.addEventListener('click', r.onClick); svg.append(hit);
      const vx = (ok(r.v) ? Math.max(x(0), x(top), ok(r.dia) ? x(r.dia) + 4 : -1e9, ok(r.mk) ? x(r.mk) + 2 : -1e9) : x(0)) + 6;
      svg.append(tx({x: Math.min(W - 2, vx), y: y + 16, 'text-anchor': vx > W - R + 30 ? 'end' : 'start'}, r.text != null ? r.text : fmt(r.v), 'fill:var(--ink);font-size:11px;font-weight:600'));
    });
    if (o.ref && ok(o.ref.v)) {
      svg.append(svgEl('line', {x1: x(o.ref.v), x2: x(o.ref.v), y1: T - 6, y2: H - B, style: 'stroke:var(--muted);stroke-width:1.4;stroke-dasharray:5 4'}));
      svg.append(tx({x: x(o.ref.v), y: 11, 'text-anchor': x(o.ref.v) > W - 90 ? 'end' : 'middle'}, o.ref.label, 'fill:var(--muted);font-size:11px;font-weight:600'));
    }
    return svg;
  }, 300);
}

// ---------------------------------------------------------------- one segmented bar (a split of one whole)
// Round C2a (Divyam, 28 Nov 2026, audit #30): parts [{label, v, color, text}] that add up to one whole (Fixed against variable
// cost: the cost types' paise per pick), drawn as one bar, left to right, each part its width; a part wide enough carries its
// text on it; the key under it names every part with its text, so a small part is never lost. o: {aria, fmt, total (words at
// the right end)}. A part with no figure is left out (the caller names it), never drawn as 0. CQ3: p.onClick makes a part a button (p.on: the one picked), o.nokey leaves the key out (the table under it names the parts).
function segBar(parts, o = {}) {
  const P = parts.filter((p) => ok(p.v) && p.v > 0), T = P.reduce((a, p) => a + p.v, 0), fmt = o.fmt || pn;
  if (!(T > 0)) return el('p', {class: 'empty', text: o.empty || 'Nothing to split on this day. Next: pick another day.'});
  const svgBox = fitted((W) => {
    const H = 44, L = 2, R = 2, svg = svgRoot(W, H, o.aria), x = (v) => L + (W - L - R) * v / T;
    let run = 0;
    for (const p of P) {
      const x0 = x(run), w = Math.max(1, x(run + p.v) - x0), txt = p.text != null ? p.text : fmt(p.v);
      svg.append(tip(svgEl('rect', {x: x0, y: 6, width: w, height: 30, class: 'segp', 'data-part': p.label, style: `fill:${p.color};stroke:${p.on ? 'var(--ink)' : 'var(--panel)'};stroke-width:${p.on ? 2 : 1.5}${p.onClick ? ';cursor:pointer' : ''}`, ...(p.onClick ? {onclick: p.onClick} : {})}), `${p.label}: ${txt}`));
      if (w >= txt.length * 6.2 + 8) svg.append(tx({x: x0 + w / 2, y: 25, 'text-anchor': 'middle', 'pointer-events': 'none'}, txt, `fill:${inkOn(p.color)};font-size:11px;font-weight:600`));
      run += p.v;
    }
    return svg;
  }, 260);
  const out = parts.filter((p) => !(ok(p.v) && p.v > 0));
  return el('div', {class: 'segbar'}, svgBox, out.length ? el('p', {class: 'note', text: `Not in the bar (no figure, or at or below 0): ${out.map((p) => `${p.label} ${ok(p.v) ? fmt(p.v) : '—'}`).join(', ')}. Next: see the table under it.`}) : null, o.nokey ? null : el('div', {class: 'legend'}, P.map((p) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${p.color}`}), `${p.label} ${p.text != null ? p.text : fmt(p.v)}`)),
    o.total ? el('span', {class: 'lg', text: o.total}) : null));
}

// ---------------------------------------------------------------- stacked bars, one per day
// o: {dates, xlabels, tips, layers: [{name, color, vals}], fmt, aria, onPick(date), pickDates, total (label the top of each
// bar), line: {name, vals, color} (a dashed line over the bars, e.g. the headline it should add up to)}.
// Every segment has its own hover text (day, layer, value, share of the bar, total) and opens the day on click; a segment tall
// enough carries its value. Segments carry data-layer so hlStack can highlight one layer from the legend.
function stackBars(o) {
  const n = o.dates.length, fmt = o.fmt || pn;
  return fitted((W) => {
    const L = 48, R = 10, T = 22, B = 34, H = o.h || 240;
    const tot = o.dates.map((_, i) => o.layers.reduce((a, l) => a + (ok(l.vals[i]) ? l.vals[i] : 0), 0));
    const lineV = o.line ? o.line.vals.filter(ok) : [];
    let [a, b, ticks] = niceRange(0, Math.max(...tot, ...lineV, 1e-9));
    if (o.int) ticks = ticks.filter((t) => Number.isInteger(t));   // counts: whole-number ticks only
    const slot = (W - L - R) / n, bw = Math.min(40, slot * 0.7), Y = (v) => T + (H - T - B) * (1 - (v - a) / ((b - a) || 1));
    const svg = svgRoot(W, H, o.aria);
    const tl = axisLabels(ticks);
    ticks.forEach((t, k) => { svg.append(svgEl('line', {x1: L, x2: W - R, y1: Y(t), y2: Y(t), style: 'stroke:var(--line);stroke-width:1'})); svg.append(tx({x: L - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'ytick'}, tl[k])); });
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - L - R) / (o.xlabels ? 90 : 58)))));
    const pick = (i) => o.onPick ? () => o.onPick(o.pickDates ? o.pickDates[i] : o.dates[i]) : null;
    o.dates.forEach((d, i) => {
      const cx = L + slot * (i + 0.5), edge = cx + 22 > W, when = o.tips ? o.tips[i] : o.xlabels ? o.xlabels[i] : dfmt(d);
      if (!((n - 1 - i) % every)) svg.append(tx({x: edge ? W - 2 : cx, y: H - 12, 'text-anchor': edge ? 'end' : 'middle'}, o.xlabels ? o.xlabels[i] : dfmt(d)));
      // the whole column first (behind the segments): hovering above a short bar still gives the day's breakdown
      const none = !!o.gaps && o.layers.every((l) => !ok(l.vals[i]));   // BM4: o.gaps = a day with no figure on any layer is a gap ("—"), never 0
      const parts = o.layers.map((l) => ok(l.vals[i]) && l.vals[i] > 0 ? `${l.name} ${fmt(l.vals[i])}` : null).filter(Boolean);
      const hit = svgEl('rect', {x: cx - slot / 2, y: T, width: slot, height: H - T - B, style: `fill:transparent;${o.onPick ? 'cursor:pointer' : ''}`});
      tip(hit, none ? `${when}: no figure` : `${when}: ${parts.join(' · ') || 'nothing'} · total ${fmt(tot[i])}`); if (pick(i)) hit.addEventListener('click', pick(i)); svg.append(hit);
      let run = 0;
      o.layers.forEach((l, k) => {
        const v = ok(l.vals[i]) ? l.vals[i] : 0; if (v <= 0) return;
        const h = Math.max(0.5, Y(run) - Y(run + v));
        const r = svgEl('rect', {x: cx - bw / 2, y: Y(run + v), width: bw, height: h, class: 'sbseg', 'data-layer': k, style: `fill:${l.color};${l.fade ? 'opacity:.45' : ''}${o.onPick ? ';cursor:pointer' : ''}`});
        tip(r, `${when} · ${l.name}: ${fmt(v)}${tot[i] > 0 ? ` (${pn(100 * v / tot[i], 0)}% of the bar)` : ''} · total ${fmt(tot[i])}`); if (pick(i)) r.addEventListener('click', pick(i)); svg.append(r);
        if (h >= 15 && bw >= 30) { const t = tx({x: cx, y: Y(run + v / 2) + 4, 'text-anchor': 'middle', 'data-layer': k, class: 'sbval', 'pointer-events': 'none'}, fmt(v), `fill:${inkOn(l.color)};font-size:10px;font-weight:600`); svg.append(t); }
        run += v;
      });
      if (o.total !== false && (slot >= 30 || i === n - 1 || none)) svg.append(tx({x: cx, y: Y(Math.max(run, o.line && ok(o.line.vals[i]) ? o.line.vals[i] : 0)) - 5, 'text-anchor': cx > W - 20 ? 'end' : 'middle', 'pointer-events': 'none'}, none ? '—' : fmt(o.line && ok(o.line.vals[i]) ? o.line.vals[i] : run), 'fill:var(--ink);font-size:10.5px;font-weight:600'));
    });
    if (o.line) o.dates.forEach((d, i) => { const v = o.line.vals[i]; if (!ok(v)) return; const cx = L + slot * (i + 0.5);
      svg.append(svgEl('line', {x1: cx - bw / 2 - 3, x2: cx + bw / 2 + 3, y1: Y(v), y2: Y(v), 'pointer-events': 'none', style: `stroke:${o.line.color || 'var(--ink)'};stroke-width:2;stroke-dasharray:4 3`})); });
    return svg;
  }, Math.min(300, 60 + n * 14));
}
// Dark or white text for a value drawn on a fill (a hex colour or a CSS variable), by the fill's luminance and the theme.
function inkOn(color) {
  let c = String(color || '').trim(); const m = c.match(/^var\((--[\w-]+)\)$/); if (m) c = css(m[1]);
  const h = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if (!h) return '#fff';
  const x = h[1].length === 3 ? h[1].split('').map((d) => d + d).join('') : h[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#14250a' : '#fff';
}
const stackKey = (layers) => el('div', {class: 'legend'}, layers.map((l) => el('span', {class: 'lg'}, el('span', {class: 'sq', style: `background:${l.color};${l.fade ? 'opacity:.45' : ''}`}), l.name)));
// Stacked bars with a legend that highlights one layer: click a layer to bring it forward and fade the rest; click it again
// (or another) to change. Remembered per chart (key) while the app is open. extra: nodes appended to the legend.
// Round C1 (audit #26): inside it, the segments carry their value only for the layer picked in the legend (style.css .sbval);
// with none picked, only the bars' totals; every value stays in the hover text.
const HL = {};
function hlStack(o, key, extra) {
  const box = el('div', {class: 'hlbox'}), set = (k) => { HL[key] = k; if (k == null) box.removeAttribute('data-hl'); else box.setAttribute('data-hl', k); for (const b of box.querySelectorAll('.lg[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k) === String(k) ? 'true' : 'false'); };
  const leg = el('div', {class: 'legend hl-legend'}, o.layers.map((l, k) => el('button', {type: 'button', class: 'lg', 'data-k': k, 'aria-pressed': 'false', title: `Highlight ${l.name} and show its values on the bars`, onclick: () => set(HL[key] === k ? null : k)},
    el('span', {class: 'sq', style: `background:${l.color}`}), l.name)), ...(extra || []));
  box.append(stackBars(o), leg);
  if (HL[key] != null && HL[key] < o.layers.length) set(HL[key]);
  return box;
}

// ---------------------------------------------------------------- Targets: a small range bar (now, bm, best, target)
// Same marks as the by-loom charts: current = lime bar, benchmark = tick, best = green dot, target = hollow diamond.
// Round C3 (audit #22, #23): o.w draws it narrower (a table cell); the marks keep their size.
function rangeBar(o) {
  const vs = [o.now, o.bm, o.best, o.tg].filter(ok), Wb = o.w || 132;
  const s = svgEl('svg', {class: 'rbar', width: Wb, height: 20, viewBox: `0 0 ${Wb} 20`, role: 'img', 'aria-label': o.aria || 'Now, benchmark, best and target'});
  if (!vs.length) return s;
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.02 || 1; lo -= pad; hi += pad;
  const x = (v) => 8 + (Wb - 16) * (v - lo) / (hi - lo);
  s.append(svgEl('line', {x1: 4, x2: Wb - 4, y1: 10, y2: 10, style: 'stroke:var(--line);stroke-width:2;stroke-linecap:round'}));
  if (ok(o.bm)) s.append(svgEl('rect', {x: x(o.bm) - 1.2, y: 2, width: 2.4, height: 16, style: 'fill:var(--barline)'}));
  if (ok(o.best)) s.append(svgEl('circle', {cx: x(o.best), cy: 10, r: 4.5, style: 'fill:var(--good);stroke:var(--panel);stroke-width:1.2'}));
  if (ok(o.tg)) { const c = x(o.tg); s.append(svgEl('path', {d: `M${c} 4L${c + 6} 10L${c} 16L${c - 6} 10Z`, style: 'fill:var(--panel);stroke:var(--barline);stroke-width:1.6'})); }
  if (ok(o.now)) s.append(svgEl('rect', {x: x(o.now) - 3, y: 5, width: 6, height: 10, rx: 1.5, style: 'fill:var(--bar);stroke:var(--barline);stroke-width:1'}));
  tip(s, o.title || [['now', o.now], ['bm', o.bm], ['best', o.best], ['target', o.tg]].filter((p) => ok(p[1])).map((p) => `${p[0]} ${(o.fmt || pn)(p[1])}`).join(' · '));
  return s;
}

// ---------------------------------------------------------------- Round C3: a small gap bar in a table cell (audit #24, #43)
// v: the gap; max: the column's largest |gap| (the bar's half width, or full width with one: true for a gap that is never
// below 0); tone 'bad' | 'good' | null (grey). No text: the cell's figure sits beside it. A gap with no figure: no bar.
function gapBar(v, max, o = {}) {
  const Wb = o.w || 56, s = svgEl('svg', {class: 'gbar', width: Wb, height: 10, viewBox: `0 0 ${Wb} 10`, 'aria-hidden': 'true'});
  if (!ok(v) || !(max > 0)) return s;
  const one = !!o.one, mid = one ? 1 : Wb / 2, half = one ? Wb - 2 : Wb / 2 - 1, len = Math.min(1, Math.abs(v) / max) * half;
  s.append(svgEl('line', {x1: mid, x2: mid, y1: 0, y2: 10, style: 'stroke:var(--muted);stroke-width:1'}));
  const col = o.tone === 'bad' ? 'var(--bad)' : o.tone === 'good' ? 'var(--good)' : 'var(--muted-2)';
  if (len > 0) s.append(svgEl('rect', {x: v < 0 && !one ? mid - len : mid, y: 2, width: Math.max(1, len), height: 6, rx: 1, style: `fill:${col}`}));
  return s;
}
// A table cell: the figure, then its gap bar under it; sorts on the gap.
const gapCell = (text, v, max, o) => sortAs(el('span', {class: 'gcell'}, el('span', {text}), gapBar(v, max, o)), ok(v) ? v : null);
const gapMax = (vals) => Math.max(0, ...vals.filter(ok).map(Math.abs));

// ---------------------------------------------------------------- Round C3: a scatter with its fit line (audit #12)
// Divyam's call (28 Nov 2026): one exception to "no scatters", the owner's Compressor kWh against the fit. pts: [{x, y, out
// (an outlier, ringed red), title, onClick}]; o: {aria, xAxis, yAxis, line: [[x0, y0], [x1, y1]] (the fit), lineName, fmtX, fmtY}.
function scatterChart(pts, o = {}) {
  const P = (pts || []).filter((p) => ok(p.x) && ok(p.y));
  if (P.length < 2) return el('p', {class: 'empty', text: o.empty || 'Fewer than two days to draw. Next: pick a longer period.'});
  return fitted((W) => {
    const H = Math.round(Math.min(300, Math.max(220, W * 0.5))), L = 54, R = 14, T = 14, B = 42, svg = svgRoot(W, H, o.aria);
    const xs = P.map((p) => p.x).concat(o.line ? o.line.map((q) => q[0]) : []), ys = P.map((p) => p.y).concat(o.line ? o.line.map((q) => q[1]) : [], o.line2 ? o.line2.map((q) => q[1]) : []);
    const [xa, xb, xt] = niceRange(Math.min(...xs), Math.max(...xs)), [ya, yb, yt] = niceRange(Math.min(...ys), Math.max(...ys));
    const X = (v) => L + (W - L - R) * (v - xa) / ((xb - xa) || 1), Y = (v) => T + (H - T - B) * (1 - (v - ya) / ((yb - ya) || 1));
    const ytl = axisLabels(yt), xtl = axisLabels(xt);
    yt.forEach((t, k) => { svg.append(svgEl('line', {x1: L, x2: W - R, y1: Y(t), y2: Y(t), style: 'stroke:var(--line);stroke-width:1'})); svg.append(tx({x: L - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'ytick'}, ytl[k])); });
    const every = Math.max(1, Math.ceil(xt.length / Math.max(2, Math.floor((W - L - R) / 56))));
    xt.forEach((t, i) => { svg.append(svgEl('line', {x1: X(t), x2: X(t), y1: T, y2: H - B, style: 'stroke:var(--line);stroke-width:1;opacity:.6'})); if (!(i % every)) svg.append(tx({x: X(t), y: H - B + 14, 'text-anchor': 'middle', class: 'xtick'}, xtl[i])); });
    if (o.xAxis) svg.append(tx({x: L + (W - L - R) / 2, y: H - 4, 'text-anchor': 'middle'}, o.xAxis));
    if (o.yAxis) { const t = tx({x: 12, y: T + (H - T - B) / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${T + (H - T - B) / 2})`}, o.yAxis); svg.append(t); }
    // CQ4: a second line in grey (the line at the level before a step); p.dim draws a point paler
    if (o.line2) { const l2 = svgEl('line', {x1: X(o.line2[0][0]), y1: Y(o.line2[0][1]), x2: X(o.line2[1][0]), y2: Y(o.line2[1][1]), class: 'fitline2', style: 'stroke:var(--muted);stroke-width:1.4;stroke-dasharray:3 4'}); tip(l2, o.line2Name || 'The line before'); svg.append(l2); }
    if (o.line) { const ln = svgEl('line', {x1: X(o.line[0][0]), y1: Y(o.line[0][1]), x2: X(o.line[1][0]), y2: Y(o.line[1][1]), class: 'fitline', style: 'stroke:var(--ink);stroke-width:1.6;stroke-dasharray:6 4'}); tip(ln, o.lineName || 'The fit'); svg.append(ln); }
    for (const p of P) {
      const c = svgEl('circle', {cx: X(p.x), cy: Y(p.y), r: 4.5, class: p.out ? 'scpt out' : 'scpt', style: `fill:${CC[0]};fill-opacity:${p.dim ? .32 : .85};stroke:${p.out ? 'var(--bad)' : 'var(--panel)'};stroke-width:${p.out ? 2.5 : 1}${p.onClick ? ';cursor:pointer' : ''}`});
      tip(c, p.title || `${(o.fmtX || pn)(p.x)} · ${(o.fmtY || pn)(p.y)}`); if (p.onClick) c.addEventListener('click', p.onClick); svg.append(c);
      if (p.out) { const lb = p.label || 'outlier', ax = X(p.x) > W - 70 ? 'end' : 'start'; svg.append(tx({x: X(p.x) + (ax === 'end' ? -8 : 8), y: Y(p.y) - 7, 'text-anchor': ax}, lb, 'fill:var(--bad);font-size:11px;font-weight:600')); }
    }
    return svg;
  }, 280);
}

// Ranked bars with a sort bar (12 Nov 2026): Name and Value, plus any o.sortBases [{v, label, get}]. o.nosort: none.
// 18 Nov 2026: o.nameLabel / o.sortLabel name the two bases after what they are ("Loom", "Warp breaks per 100k picks");
// o.limit draws only the first n rows after sorting, so a basis ranks every row, not just the n drawn; o.sortDir is the
// default order of the value basis ('d' highest first, 'a' lowest first: worst first either way).
function barBases(o, valLabel) {
  return [{v: 'name', label: o.nameLabel || 'Name', get: (r) => r.label, d: 'a'}, {v: 'val', label: valLabel || o.sortLabel || 'Value', get: (r) => ok(r.v) ? r.v : null}, ...(o.sortBases || [])];
}
const barCut = (R, o) => o.limit ? R.slice(0, o.limit) : R;
// Round SA (Divyam, 23 Dec 2026): a chart that draws only its first o.limit bars says so above them ("Showing the first 15 of 19 qualities") and
// draws them all from its Show all button. o.more: what the bars are ("qualities", "looms"); a chart without it has its own Show all, or no
// limit. Open while the page is open, by chart, as a long table's Show all rows (TOPEN); every redraw and every sort keeps it.
const BARALL = new Set();
function barMore(R, o, draw) {
  if (!o.more || !o.limit || R.length <= o.limit) return draw(barCut(R, o));
  const id = o.sortId || o.aria, box = el('div', {class: 'barmore'});
  const paint = () => {
    const all = BARALL.has(id);
    const btn = el('button', {type: 'button', class: 'link', 'aria-expanded': all ? 'true' : 'false', text: all ? `Show the first ${o.limit}` : `Show all ${R.length} ${o.more}`, onclick: () => {
      const y0 = btn.getBoundingClientRect().top;
      if (all) BARALL.delete(id); else BARALL.add(id);
      const b = paint(), d = b.getBoundingClientRect().top - y0, sc = b.closest('dialog');
      b.focus({preventScroll: true});
      if (d < 0) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }   // closing: the button stays where it was on screen
    }});
    box.replaceChildren(el('p', {class: 'note barn', text: all ? `Showing all ${R.length} ${o.more}` : `Showing the first ${o.limit} of ${R.length} ${o.more}, in this order`}), draw(all ? R : barCut(R, o)), btn);
    return btn;
  };
  paint();
  return box;
}
function hbars(rows, o = {}) { return o.nosort || rows.length < 3 ? hbars0(barCut(rows, o), o) : sortableChart(o.sortId || o.aria || 'hbars', rows, barBases(o), (R) => barMore(R, o, (X) => hbars0(X, o)), {b: 'val', d: o.sortDir || 'd'}); }
function signedBars(rows, o = {}) { return o.nosort || rows.length < 3 ? signedBars0(barCut(rows, o), o) : sortableChart(o.sortId || o.aria || 'sbars', rows, barBases(o), (R) => barMore(R, o, (X) => signedBars0(X, o)), {b: 'val', d: o.sortDir || 'd'}); }
