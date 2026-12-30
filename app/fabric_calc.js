// W2 Looms · app/fabric_calc.js — The fabric masters' timelines and the realisation analysis, as pure functions.
// No DOM and no page state: tests/test_fabric_calc.py runs them under Node on hand-made masters. The one place where a
// loom-day becomes metres, sale value, realisation and profit, used by both the Realisation screen and the impact preview
// of the Approvals inbox (failure case 39: one shared, tested place).
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';

const FC_PICKS_PER_INCH = 39.37;   // fabric picks ÷ 39.37 = the costing basis (metres × picks per inch), as everywhere in the app
const FC_NE = 5315;                // denier = 5315 ÷ Ne, as the fabric app converts a cotton count
// a TPM yarn with no extra entered costs its base rate + this (Round E1, audit H1: Settings tpm_extra_rs_kg, owner only; 50 as the fabric app prices it)
const FC_TPM_EXTRA = () => LIM('tpm_extra_rs_kg');
const FC_SALE = ['price', 'vatav_pct', 'brokering_pct', 'processing_charge', 'transport_charge', 'rfd_shortage_pct'];
const FC_HG = 'hg:';               // a link keyed by a loom head group is stored as 'hg:<head group>' in fm_style_links.style (10 Nov 2026)
const FC_ASSOLD = 'As sold';       // the third basis (R1, 11 Nov 2026): each link valued on its own default record, so coverage can reach 100%
const FC_BASES = ['Greige', 'RFD', FC_ASSOLD];
const fcIsHg = (style) => String(style || '').startsWith(FC_HG);
const fcHgName = (style) => fcIsHg(style) ? String(style).slice(FC_HG.length) : String(style || '');
// Round LNK (B chain, 21 Dec 2026): a direct link, one Toyota name valued as a fabric from a date, is stored as
// 'nm:<the name's Style-map key>' in fm_style_links.style (no migration: fm_link_style takes any non-empty style text)
const FC_NM = 'nm:';
const fcIsNm = (style) => String(style || '').startsWith(FC_NM);
const fcNmName = (style) => fcIsNm(style) ? String(style).slice(FC_NM.length) : String(style || '');
// a link's key as shown: without its 'hg:' or 'nm:' prefix
const fcLinkLabel = (style) => fcNmName(fcHgName(style));
// does the masters' link list hold any direct link? (worked once per link list: fcWith makes a new one)
const FC_NMC = new WeakMap();
function fcHasNm(M) {
  const L = M && M.links;
  if (!L) return false;
  if (!FC_NMC.has(L)) FC_NMC.set(L, Object.keys(L).some(fcIsNm));
  return FC_NMC.get(L);
}
// Python's urllib.parse.unquote: each run of %XX bytes decoded as UTF-8, a byte sequence that is not UTF-8 becoming U+FFFD
// (errors='replace', one per maximal bad subpart), a '%' not followed by two hex digits left as it is. Never throws.
function fcUnquote(s) {
  return String(s).replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try { return decodeURIComponent(run); } catch (e) { /* not UTF-8: decoded by hand below */ }
    const b = run.match(/%[0-9A-Fa-f]{2}/g).map((h) => parseInt(h.slice(1), 16));
    let out = '', i = 0;
    while (i < b.length) {
      const c = b[i];
      if (c < 0x80) { out += String.fromCharCode(c); i += 1; continue; }
      let n = 0, lo = 0x80, hi = 0xBF;
      if (c >= 0xC2 && c <= 0xDF) n = 1;
      else if (c >= 0xE0 && c <= 0xEF) { n = 2; if (c === 0xE0) lo = 0xA0; if (c === 0xED) hi = 0x9F; }
      else if (c >= 0xF0 && c <= 0xF4) { n = 3; if (c === 0xF0) lo = 0x90; if (c === 0xF4) hi = 0x8F; }
      if (!n) { out += '\uFFFD'; i += 1; continue; }
      let cp = c & (n === 1 ? 0x1F : n === 2 ? 0x0F : 0x07), j = 1;
      for (; j <= n; j++) {
        const x = b[i + j];
        if (x === undefined || x < (j === 1 ? lo : 0x80) || x > (j === 1 ? hi : 0xBF)) break;
        cp = (cp << 6) | (x & 0x3F);
      }
      if (j <= n) { out += '\uFFFD'; i += j; continue; }
      out += String.fromCodePoint(cp); i += n + 1;
    }
    return out;
  });
}
// A Toyota style name's Style-map key, as pipeline.py's decode_style: URL-decoded, spaces squeezed, spaces and '-' trimmed
// from both ends, upper case (tested equal to decode_style and fabric_masters.style_key)
const FC_SK = new Map();
function fcStyleKey(s) {
  const t = String(s || '');
  if (!FC_SK.has(t)) FC_SK.set(t, fcUnquote(t).replace(/\s+/g, ' ').replace(/^[ -]+|[ -]+$/g, '').toUpperCase());
  return FC_SK.get(t);
}
// The link's default basis lives in its note as JSON ({"basis": "Greige"|"RFD"}, R1): no migration, append-only rules and
// undo untouched (a changed default is a correction row with the same fabrics and a new note). Blank = greige where a greige
// record is linked, else RFD.
function fcNoteBasis(note) {
  if (note == null || note === '') return null;
  try { const o = typeof note === 'string' ? JSON.parse(note) : note; const b = o && o.basis; return b === 'RFD' || b === 'Greige' ? b : null; } catch (e) { return null; }
}
function fcLinkDefault(v) {   // v: a link's value {greige, rfd, basis}
  if (!v) return null;
  if (v.basis === 'RFD' && v.rfd != null) return 'RFD';
  if (v.basis === 'Greige' && v.greige != null) return 'Greige';
  return v.greige != null ? 'Greige' : v.rfd != null ? 'RFD' : null;
}
const fcNum = (v) => typeof v === 'number' && isFinite(v) ? v : (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? +v : null);
const fcPct = (v) => (fcNum(v) ?? 0) / 100;

// ---- timelines. entries: [{id, eff_from, value, void_of}] of one field. The live entry in force on day d: voids and voided
// entries are skipped (a void that is itself voided brings its target back), the latest eff_from on or before d wins, and on
// the same eff_from the later entry (higher id) wins (case 30). The same rule as migration 0007 and fabric_masters.in_force.
function fcInForce(entries, d) {
  if (!entries || !entries.length) return null;
  const voided = new Set(entries.filter((e) => e.void_of != null).map((e) => e.void_of));
  const liveVoid = new Set(entries.filter((e) => e.void_of != null && !voided.has(e.id)).map((e) => e.void_of));
  let best = null;
  for (const e of entries) {
    if (e.void_of != null || liveVoid.has(e.id) || String(e.eff_from) > d) continue;
    if (!best || String(e.eff_from) > String(best.eff_from) || (String(e.eff_from) === String(best.eff_from) && e.id > best.id)) best = e;
  }
  return best;
}
// The window an entry covers: from its eff_from to the day before the next live entry (null = open ended).
function fcWindow(entries, entry) {
  const later = entries.filter((e) => e !== entry && e.void_of == null && String(e.eff_from) > String(entry.eff_from) && fcInForce(entries, String(e.eff_from)) === e);
  const next = later.map((e) => String(e.eff_from)).sort()[0] || null;
  return {from: String(entry.eff_from), to: next ? fcAddDays(next, -1) : null};
}
function fcAddDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

// ---- masters from the rows the database returns (fm_* tables, admin only)
function fcMasters(rows) {
  const M = {fab: {}, sale: {}, yarn: {}, rate: {}, links: {}, version: rows.version || null};
  const put = (o, uid, field, e) => { ((o[uid] = o[uid] || {})[field] = o[uid][field] || []).push(e); };
  const ent = (r, value) => ({id: +r.id, eff_from: String(r.eff_from).slice(0, 10), value, void_of: r.void_of == null ? null : +r.void_of, mode: r.mode, at: r.created_at, by: r.created_by, request_id: r.request_id});
  for (const r of rows.fabric_versions || []) put(M.fab, +r.fabric_uid, r.field, ent(r, r.value));
  for (const r of rows.sale_rates || []) put(M.sale, +r.fabric_uid, r.field, ent(r, r.value));
  for (const r of rows.yarn_versions || []) put(M.yarn, +r.yarn_uid, r.field, ent(r, r.value));
  for (const r of rows.yarn_rates || []) (M.rate[+r.yarn_uid] = M.rate[+r.yarn_uid] || []).push(Object.assign(ent(r, fcNum(+r.rate)), {src_date: r.src_date}));
  for (const r of rows.style_links || []) (M.links[r.style + '|' + r.width] = M.links[r.style + '|' + r.width] || []).push(Object.assign(ent(r, {greige: r.greige_uid == null ? null : +r.greige_uid, rfd: r.rfd_uid == null ? null : +r.rfd_uid, basis: fcNoteBasis(r.note)}), {style: r.style, width: r.width}));
  // Round GL1: rows.guesses = the guess store, passed only while link_guesses_on is On (fcGuessRows); none = no M.gs
  if (rows.guesses) M.gs = fcGuessMap(rows.guesses);
  return M;
}
// Round GL1: the guess store to give fcMasters, or null: only while the switch link_guesses_on is 1 (on = appLim's value)
const fcGuessRows = (on, store) => on === 1 && store && typeof store === 'object' && Array.isArray(store.open) ? store : null;
// A copy of the masters with one more (hypothetical) entry, for the impact preview. edit: {table: 'fab'|'sale'|'yarn'|'rate'|
// 'links', uid (or key for links), field, value, eff_from, mode: 'new'|'correction'}. A correction lands on the eff_from of
// the entry in force on edit.eff_from, as the database does.
function fcWith(M, edit) {
  if (Array.isArray(edit)) {   // several edits (a "possibly a different fabric" request): applied one after another
    let cur = {M, eff_from: null};
    for (const e of edit) { const n = fcWith(cur.M, e); cur = {M: n.M, eff_from: cur.eff_from && cur.eff_from < n.eff_from ? cur.eff_from : n.eff_from}; }
    return cur;
  }
  const C = {fab: {...M.fab}, sale: {...M.sale}, yarn: {...M.yarn}, rate: {...M.rate}, links: {...M.links}, version: M.version};
  if (M.gs) C.gs = M.gs;   // Round GL1: the guesses go with the copy
  const src = edit.table === 'rate' ? (M.rate[edit.uid] || []) : edit.table === 'links' ? (M.links[edit.uid] || []) : ((M[edit.table][edit.uid] || {})[edit.field] || []);
  let eff = edit.eff_from;
  if (edit.mode === 'correction') { const cur = fcInForce(src, edit.eff_from); if (cur) eff = cur.eff_from; }
  const e = {id: Number.MAX_SAFE_INTEGER, eff_from: eff, value: edit.value, void_of: null, mode: edit.mode || 'new'};
  if (edit.table === 'rate' || edit.table === 'links') C[edit.table][edit.uid] = src.concat([e]);
  else C[edit.table][edit.uid] = Object.assign({}, M[edit.table][edit.uid] || {}, {[edit.field]: src.concat([e])});
  return {M: C, eff_from: eff};
}

const fcVal = (byField, field, d) => { const e = fcInForce((byField || {})[field], d); return e ? e.value : null; };
function fcFabricAt(M, uid, d) {
  const F = M.fab[uid];
  if (!F) return null;
  const o = {uid};
  for (const k of Object.keys(F)) o[k] = fcVal(F, k, d);
  for (const k of FC_SALE) o[k] = fcVal(M.sale[uid], k, d);
  return o;
}
function fcFabricName(M, uid, d) {
  const f = fcFabricAt(M, uid, d || '9999-12-31');
  if (!f) return 'Fabric ' + uid;
  const rs = fcNum(f.reed_space_in);
  const nm = String(f.name || '').trim();
  return `${nm}${rs != null && !new RegExp(`\\b${Math.floor(rs + 0.5)}$`).test(nm) ? ' ' + Math.floor(rs + 0.5) : ''}${f.finish === 'RFD' ? ' (RFD)' : ''}`.trim();
}
// Denier of a yarn (a TPM yarn with no count of its own takes its base yarn's), as the fabric app's Ve().
function fcDenier(M, yuid, d, seen) {
  const Y = M.yarn[yuid]; if (!Y) return null;
  const n = fcNum(fcVal(Y, 'count', d));
  if (n && n > 0) return fcVal(Y, 'count_unit', d) === 'Ne' ? FC_NE / n : n;
  const b = fcVal(Y, 'base_yarn_id', d);
  if (fcVal(Y, 'kind', d) === 'tpm' && b != null && !(seen || []).includes(yuid)) return fcDenier(M, +b, d, (seen || []).concat([yuid]));
  return null;
}
// Rate per kg in force on d: a base yarn's own rate; a TPM yarn's base rate + its extra (50 when blank).
function fcYarnRate(M, yuid, d, seen) {
  const Y = M.yarn[yuid]; if (!Y || (seen || []).includes(yuid)) return null;
  if (fcVal(Y, 'kind', d) === 'tpm') {
    const b = fcVal(Y, 'base_yarn_id', d);
    const br = b == null ? null : fcYarnRate(M, +b, d, (seen || []).concat([yuid]));
    if (!br) return null;
    const x = fcNum(fcVal(Y, 'tpm_delta', d));
    return {rate: br.rate + (x == null ? FC_TPM_EXTRA() : x), base: br.rate, extra: x == null ? FC_TPM_EXTRA() : x, base_uid: br.base_uid ?? +b};
  }
  const e = fcInForce(M.rate[yuid], d);
  return e && fcNum(e.value) != null ? {rate: fcNum(e.value), base: fcNum(e.value), extra: 0, base_uid: yuid, eff_from: e.eff_from} : null;
}
// Standard yarn cost per greige metre (rupees), the fabric app's way (its Ye()): warp g/m = ends × denier ÷ 9000 × (1 +
// warp shortage); weft g/m = PPI × reed space × share of the weft parts × denier ÷ 9000 × (1 + weft shortage); cost = g/m ÷
// 1000 × rate per kg. missing lists what stops it.
function fcYarnCost(M, f, d) {
  const missing = [], lines = Array.isArray(f.lines) ? f.lines : [];
  const ppi = fcNum(f.ppi), rs = fcNum(f.reed_space_in), ws = fcPct(f.warp_shortage_pct), wf = fcPct(f.weft_shortage_pct);
  if (fcNum(f.warp_shortage_pct) == null) missing.push('warp shortage');   // blank is not 0%: the fabric app flags it too
  if (fcNum(f.weft_shortage_pct) == null) missing.push('weft shortage');
  const warp = lines.filter((l) => l.side === 'warp'), weft = lines.filter((l) => l.side === 'weft');
  if (!warp.length) missing.push('warp yarn');
  if (!weft.length) missing.push('weft yarn');
  const parts = weft.reduce((s, l) => s + (fcNum(l.parts) ?? 1), 0) || 1;
  let cost = 0, gpm = 0;
  const yarns = [];
  for (const l of lines) {
    const den = fcDenier(M, +l.yarn, d), r = fcYarnRate(M, +l.yarn, d);
    let g = null;
    if (l.side === 'warp') g = den && fcNum(l.ends) ? fcNum(l.ends) * den / 9000 * (1 + ws) : null;
    else g = den && ppi && rs ? ppi * rs * ((fcNum(l.parts) ?? 1) / parts) * den / 9000 * (1 + wf) : null;
    if (g == null) { missing.push(den ? (l.side === 'warp' ? 'warp ends' : 'pick or reed space') : 'yarn count'); continue; }
    if (!r) { missing.push('yarn rate'); continue; }
    gpm += g; cost += g / 1000 * r.rate;
    yarns.push({yarn: +l.yarn, side: l.side, gpm: g, rate: r.rate, base_uid: r.base_uid});
  }
  return missing.length ? {rm: null, missing: [...new Set(missing)], yarns} : {rm: cost, gpm, missing: [], yarns};
}
// What one greige metre of fabric f is worth on its own basis (f.finish). Greige: sale = price × (1 − VATAV). RFD (the fabric
// app's g = 1 ÷ (1 − RFD shortage) greige metres per RFD metre): sale per RFD metre = price × (1 − VATAV − brokering) −
// processing × g − transport. Realisation = sale − standard yarn cost. Both returned per greige metre, so metres woven ×
// these = rupees. Matches the fabric app's "realisation without VATAV" × metres.
// MB4: price = the price a metre as billed, vat its vatav (a share), k = the rupees of sale value a greige metre gains for each
// rupee on the billed price (greige: 1 − VATAV; RFD: (1 − VATAV − brokering) ÷ g). fcPriceNeed works the price needed with them.
function fcPerMetre(M, f, d) {
  const missing = [];
  const price = fcNum(f.price);
  if (price == null || price <= 0) missing.push('sale rate');
  const yc = fcYarnCost(M, f, d);
  missing.push(...yc.missing);
  const vat = fcPct(f.vatav_pct);
  let sale = null, g = 1, k = null;
  if (price != null && price > 0) {
    if (f.finish === 'RFD') {
      const sh = fcPct(f.rfd_shortage_pct);   // blank = 0%, as the fabric app computes it (Divyam, 10 Nov 2026: Salsa Butty RFD has none)
      g = sh < 1 ? 1 / (1 - sh) : null;
      if (g == null) missing.push('RFD shortage');
      else { sale = (price * (1 - vat - fcPct(f.brokering_pct)) - (fcNum(f.processing_charge) ?? 0) * g - (fcNum(f.transport_charge) ?? 0)) / g; k = (1 - vat - fcPct(f.brokering_pct)) / g; }
    } else { sale = price * (1 - vat); k = 1 - vat; }
  }
  return {sale, rm: yc.rm, real: sale != null && yc.rm != null ? sale - yc.rm : null, g, price, vat, k, missing: [...new Set(missing)], yarns: yc.yarns};
}

// ---- the day's cost per pick, from the costing data (the days of the basis chosen at the top, Round B2; Actual by default)
// The plant's folded cost per pick = (OPEX + B grade loss + cut piece loss − B grade revenue) ÷ A-grade folded picks. The
// analysis applies it to every pick of every loom without its B grade part, and charges each loom its own B grade metres at
// the day's net B grade loss per B grade metre, so B grade is neither shared out nor counted twice (Divyam, 10 Nov 2026).
// Round E2 (29 Nov 2026): that charge is the method before E2 (inp.e2 === false only); B grade is now valued in sale value.
// MB4 (Divyam, 25 Dec 2026; app audit change 25): the lines of the statement that stop when a loom stops, beside its compressor share, the rest of POWER and
// the cut piece loss (which the loom cost method already takes by air and by picks)
const FC_STOP_LINES = ['WARPING', 'TRANSPORT', 'TRANSPORT RFD DISPATCH', 'TRANSPORT RFD RECIVED', 'PACKING'];
function fcCostDay(day) {
  if (!day || !ok(day.fcpp) || !ok(day.afold) || day.afold <= 0) return null;
  const b = day.bgrade || {};
  const bnet = (ok(b.loss) ? b.loss : 0) - (ok(b.rev) ? b.rev : 0);
  const fold = day.fcpp / 100;                       // rupees per A-grade folded pick, incl. the B grade part
  const bpart = bnet / (day.afold * 1e5);            // that B grade part, rupees per folded pick
  // Round A3: the parts the loom cost method splits the day's cost into. pw = the POWER line (on Actual with the 0.02 ₹/pick
  // correction taken off, on Plant file as entered; Round B2); cut = the cut piece loss. The loom cost method's cost is the day as it
  // is (Round A5, 25 Nov 2026; day.pfix is not read).
  const pw = day.power && ok(day.power.amount) ? day.power.amount : null;
  return {date: day.date, fold, bpart, base: fold - bpart, bnet, bm: ok(b.m) ? b.m : null, has_rev: ok(b.rev), afold: day.afold,
          pw, cut: ok(day.cut) ? day.cut : 0,
          // MB4: warping, transport and packing of the day, as its statement has them (a line it does not have is in no cost of the day, so in no figure); null when the day carries no lines
          stop: Array.isArray(day.lines) ? day.lines.reduce((a, l) => a + (l && FC_STOP_LINES.includes(l.n) && ok(l.a) ? l.a : 0), 0) : null};
}

// ---- one analysis run. inp: {M, loomdays: [{date, loom, width, hg, fpicks, styles}], costing: [costing day], reg: [{date,
// loom, m}] (B grade register), basis: 'Greige'|'RFD'|'As sold', from, to}. Every loom-day is valued at the rates in force on
// its own date, at fabric level, then added up (case 38). Nothing is guessed: a loom-day with no link, a mixed link, no rate
// or missing construction is a gap with its reason, counted in coverage (cases 17, 32, 40). "As sold" values each loom-day
// on its link's default record (fcLinkDefault), so greige-only and RFD-only groups are both priced on one screen; Greige and
// RFD stay as what-if views. Each row carries the basis it was valued on (r.basis).
// Round N1 (N chain, 5 Dec 2026): the links that value a loom-day x ({hg, hg0, width, styles}) on day d, in one place for the
// engine below and the data issue sweep's F1, so the two cannot drift. A head-group link is saved under 'hg:' + the head
// group's Style-map name (hg0) and width; when one is in force it alone counts (one that marks the group "not a fabric to
// value" too). Without one, each style name on the loom-day is looked up on its own: [] or a null entry = unlinked.
// Round LNK (B chain, 21 Dec 2026; design 2026-12-21_one-step-linking-design.md section 5): a direct link values one name as
// another fabric from a date. When any style name on x has one in force on d ('nm:' + its Style-map key + '|' + width), the
// links are, per style name: its direct link, else the head-group link, else its plain-key link. Otherwise exactly the rule
// above. With no 'nm:' row in the masters the result is today's, loom-day for loom-day (test_no_direct_link_changes_nothing).
// Round GL1 (B chain, 21 Dec 2026; design 2026-12-21_guessed-links-design.md section 2.4): fcDayLinksA is the rule above, the
// approved links alone; fcDayLinks then fills each style name's empty slot (and only an empty one) with that slot's open, sure
// guess in force on d (fcGuessFill), when the masters carry guesses (M.gs: given only while the switch link_guesses_on is On).
// No M.gs: fcDayLinks is fcDayLinksA exactly (test_no_guess_changes_nothing).
function fcDayLinksA(M, x, d) {
  const w = String(x.width), hl = x.hg && x.hg !== 'Unassigned' ? fcInForce(M.links[FC_HG + (x.hg0 || x.hg) + '|' + w], d) : null;
  if (fcHasNm(M)) {
    const st = x.styles || [], dl = st.map((s) => fcInForce(M.links[FC_NM + fcStyleKey(s) + '|' + w], d));
    if (dl.some(Boolean)) return st.map((s, i) => dl[i] || hl || fcInForce(M.links[s + '|' + w], d));
  }
  return hl ? [hl] : (x.styles || []).map((s) => fcInForce(M.links[s + '|' + w], d));
}
function fcDayLinks(M, x, d) {
  const L = fcDayLinksA(M, x, d);
  return M.gs ? fcGuessFill(M.gs, x, d, L) : L;
}
// ---- Round GL1: guessed links (design sections 2.3 and 2.4). The fabric read keeps its guesses in fm_settings 'link_guesses'
// ({v, made_at, open: [G], decided: [G], none: [...]}); a guess is never a link. fcGuessMap keeps the open, sure ones by slot:
// '<key>|<width>' -> {id, first_day, greige, rfd}, key 'nm:<Style-map key>' (a name with no head group) or 'hg:<root>' (a
// head group with no link on that width). An open guess the Admin approved stays open (and keeps filling) until the read sees
// his link reach its loom-days.
function fcGuessMap(store) {
  const out = {};
  for (const g of (store && Array.isArray(store.open) ? store.open : [])) {
    if (!g || g.state !== 'open' || g.outcome !== 'sure' || !g.key || !g.width || !g.first_day || (g.greige == null && g.rfd == null)) continue;
    out[g.key + '|' + g.width] = {id: String(g.id), first_day: String(g.first_day), greige: g.greige == null ? null : +g.greige, rfd: g.rfd == null ? null : +g.rfd};
  }
  return out;
}
// The guess slot of one style name on loom-day x: its head group's ('hg:<root>') when x has a head group, else the name's own
// ('nm:<Style-map key>'), on x's width
const fcGuessKey = (x, s) => (x.hg && x.hg !== 'Unassigned' ? FC_HG + (x.hg0 || x.hg) : FC_NM + fcStyleKey(s)) + '|' + String(x.width);
// L: the approved links (fcDayLinksA). Each empty slot (a style name no approved link reaches) takes its slot's guess from its
// first day; a link-shaped entry {id: null, value: {greige, rfd, basis: null}, guess: id}. A loom-day with every slot filled,
// or with no style name, is returned as it is.
function fcGuessFill(gs, x, d, L) {
  if (!L.length || L.every(Boolean)) return L;
  const st = x.styles || [];
  if (L.length !== st.length) return L;
  return L.map((l, i) => {
    if (l) return l;
    const g = gs[fcGuessKey(x, st[i])];
    return g && d >= g.first_day ? {id: null, eff_from: g.first_day, value: {greige: g.greige, rfd: g.rfd, basis: null}, guess: g.id} : null;
  });
}
// ---- Fix F-4 (22 Dec 2026): what the Admin has already saved for an open guess, so it stops asking before the read closes it.
// null = still waiting for him. {st, value, hg}: 'linked' / 'pinned' (a link holds the slot; for a name, its head group's),
// 'answered' (the name's head-group answer is pending, value = that group's link on the width or null), 'moved' (the answer
// is applied and its group has no link there: the group is guessed at the next read, this guess is over). pending: the
// pending head-group answers by style; loomdays: the page's (published by the daily run, newer than the read's copy).
function fcGuessSaved(M, g, pending, loomdays) {
  const w = String(g.width), at = (k) => { const e = fcInForce(M.links[k + '|' + w], '9999-12-31'); return e ? e.value : null; };
  const set = (v, hg) => ({st: v.greige == null && v.rfd == null ? 'pinned' : 'linked', value: v, hg});
  const own = at(g.key);
  if (own) return set(own, null);
  if (!fcIsNm(g.key)) return null;
  const key = fcNmName(g.key), P = pending || {};
  const p = Object.keys(P).find((n) => P[n] && fcStyleKey(n) === key);
  if (p != null) return {st: 'answered', value: at(FC_HG + P[p].head_group), hg: P[p].head_group};
  // applied: the name's latest loom-day on the width carries its head group (a row still without one wins a tie)
  const none = (x) => !x.hg || x.hg === 'Unassigned';
  let x = null;
  for (const r of loomdays || []) {
    if (String(r.width) !== w || (x && (r.date < x.date || (r.date === x.date && !none(r))))) continue;
    if ((r.styles || []).some((s) => fcStyleKey(s) === key)) x = r;
  }
  if (!x || none(x)) return null;
  const root = x.hg0 && x.hg0 !== 'Unassigned' ? x.hg0 : x.hg, v = at(FC_HG + root);
  return v ? set(v, root) : {st: 'moved', value: null, hg: root};
}
// The approved links alone reach every style name (the data issue F1 and the guess report ask this, never the guesses)
function fcDayLinkedA(M, x, d) { const L = fcDayLinksA(M, x, d); return L.length > 0 && L.every(Boolean); }
// a loom-day valued through a direct link (any style name on it has one in force on d)
function fcDayDirect(M, x, d) {
  if (!fcHasNm(M)) return false;
  const w = String(x.width);
  return (x.styles || []).some((s) => !!fcInForce(M.links[FC_NM + fcStyleKey(s) + '|' + w], d));
}
// linked = the engine would not call the loom-day an "unlinked style" gap
function fcDayLinked(M, x, d) { const L = fcDayLinks(M, x, d); return L.length > 0 && L.every(Boolean); }
// ---- Round GL2 (B chain, 22 Dec 2026; guessed links design sections 3.1 to 3.4): what the screens draw from the guess store.
// fcGuessOpen(store): the open guesses for Actions and the brief: sure (priced on the guess: Approve, Fix, Not a fabric) and
// ask (Not sure: pick the fabric), each by picks (most first); n = all open ones; oldest = the earliest first day; decided =
// the store's decisions (the last 90 days), newest first; none = the slots with no candidate, with their reason.
function fcGuessOpen(store) {
  const S = store && typeof store === 'object' ? store : {};
  const open = (Array.isArray(S.open) ? S.open : []).filter((g) => g && g.state === 'open' && g.key && g.width && g.first_day);
  const isSure = (g) => g.outcome === 'sure' && (g.greige != null || g.rfd != null);
  const by = (a, b) => (+b.picks || 0) - (+a.picks || 0) || String(a.id).localeCompare(String(b.id));
  const sure = open.filter(isSure).sort(by), ask = open.filter((g) => !isSure(g)).sort(by);
  const firsts = open.map((g) => String(g.first_day)).sort();
  const decided = (Array.isArray(S.decided) ? S.decided : []).filter((g) => g && g.decided_at && g.state).slice().sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)) || String(a.id).localeCompare(String(b.id)));
  return {sure, ask, n: open.length, oldest: firsts[0] || null, decided, none: Array.isArray(S.none) ? S.none.filter((x) => x && x.key) : []};
}
// The words under the "guessed" tag (design 3.4) for a sum with a guessed share (fcSum's guessed and guess_ld), else null.
// The share is of the priced picks; under 1% and over 99% are said so, never "0%" or "100%" while both kinds are in it.
function fcGuessPct(share) { const p = share * 100; return p < 1 && share > 0 ? 'under 1%' : p > 99 && share < 1 ? 'over 99%' : Math.round(p) + '%'; }
function fcGuessTip(t, next) {
  if (!t || !(t.guessed > 0)) return null;
  const n = t.guess_ld || 0;
  return `Rests on ${n} loom-day${n === 1 ? '' : 's'} priced on a guessed link (${fcGuessPct(t.guessed)} of the picks priced). ${next || 'Next: Guessed links on Actions.'}`;
}
// The days of rows that rest partly on a guessed link: [{date, guessed, guess_ld}] oldest first (fcSum of each day's rows)
function fcGuessDays(rows) {
  return fcGroup(rows || [], (r) => r.date).filter((g) => g.guessed > 0).map((g) => ({date: g.key, guessed: g.guessed, guess_ld: g.guess_ld})).sort((a, b) => a.date.localeCompare(b.date));
}
function fcAnalyse(inp) {
  const {M, basis} = inp;
  // Round A7 (Divyam, 25 Nov 2026; design 2026-11-25_folded-basis-design.md): realisation on folded metres = woven metres ×
  // (1 − s), s = each quality's own folding % (Round A10, fcShortQ; was the plant's month to date) as at the date chip's day (one figure for every quality). The app
  // and the realisation notice always pass inp.s (a number, or null = no shortage yet: every priced loom-day is a gap with
  // that reason, never valued without it). inp.s left out = no shrinkage: the approvals impact preview (fcImpact, per metre
  // what-ifs, Divyam's answer 4) and the engine's older tests. inp.fold ({date: {C, w}}, as fcFoldByQuality) gives each row
  // its A-grade folded picks (r.afold).
  // Round A10: inp.s may be a map (fcShortQ: each quality its own folding %, the plant's for a row with no quality); a map with
  // no plant figure is null, as before
  const snull = inp.s !== undefined && !fcSOk(inp.s), S = snull || inp.s === undefined ? 0 : inp.s;
  const days = (inp.loomdays || []).filter((x) => (!inp.from || x.date >= inp.from) && (!inp.to || x.date <= inp.to));
  const cost = new Map((inp.costing || []).map((c) => [c.date, fcCostDay(c)]));
  const bReg = new Map();
  for (const e of inp.reg || []) { const k = e.date + '|' + e.loom; bReg.set(k, (bReg.get(k) || 0) + (ok(e.m) ? e.m : 0)); }
  const regDays = new Set((inp.reg || []).map((e) => e.date));
  const regTotal = new Map();
  for (const e of inp.reg || []) regTotal.set(e.date, (regTotal.get(e.date) || 0) + (ok(e.m) ? e.m : 0));
  const picksOf = new Map(), picksDay = new Map();   // costing picks per loom-day (to share a loom's B grade over its records on a changeover day) and per day
  for (const x of days) {
    const k = x.date + '|' + x.loom, P = (x.fpicks || 0) / FC_PICKS_PER_INCH;
    picksOf.set(k, (picksOf.get(k) || 0) + P); picksDay.set(x.date, (picksDay.get(x.date) || 0) + P);
  }
  // B grade per day (Divyam, 10 Nov 2026: each loom's own B grade is charged to that loom). The day's net B grade loss is
  // charged per B grade metre: to each loom for its own register metres, and what the register cannot pin to a loom of the
  // day (no register, a row with no loom, fewer metres than the costing) spread over every pick of the day, as the plant's
  // folded formula does. So the day's charges always add up to its net B grade loss (review 2). rate = net loss ÷ the larger
  // of the costing's and the register's B grade metres.
  // Round E2 (Divyam, 29 Nov 2026; design 2026-11-29_round-e2-b-grade-sale-value-design.md): B grade leaves the cost side and
  // is valued in sale value. The same metres as before: the day's B grade metres = the larger of the costing's and the
  // register's; each loom's own register metres are pinned to it (shared over its records by picks); the rest (no register, a
  // register row on a loom with no picks, fewer metres than the costing) is spread over the day's priced loom-days by picks
  // (fcBSpread, call 3). The rupee charge (rate, spread) is kept only for the method before E2 (inp.e2 === false: the
  // realisation notice re-works a day told on an earlier method like for like, call 5).
  const legacy = inp.e2 === false, bday = new Map();
  for (const [d, c] of cost) {
    if (!c || !picksDay.get(d)) continue;
    const denom = Math.max(c.bm || 0, regTotal.get(d) || 0);
    const rate = denom > 0 ? c.bnet / denom : 0;
    let pinned = 0, pm = 0;
    for (const [k, m] of bReg) if (k.startsWith(d + '|') && picksOf.get(k) > 0) { pinned += m * rate; pm += m; }   // a loom stopped all day has no picks to carry it: spread
    bday.set(d, {rate, spread: (c.bnet - pinned) / picksDay.get(d), pinned, unpinned: c.bnet - pinned, reg: regDays.has(d), m: denom, pm, um: Math.max(0, denom - pm)});
  }
  const rows = [];
  for (const x of days) {
    const P = (x.fpicks || 0) / FC_PICKS_PER_INCH;
    const r = {date: x.date, loom: x.loom, width: String(x.width), hg: x.hg, hg0: x.hg0 || x.hg, styles: x.styles || [], picks: P, metres: null, fabric: null, basis: null,
               sale: null, real: null, bcharge: null, costed: false, gap: null};
    if (x.plant) r.plant = true;   // MB2: the plant's own figure for a loom-shift whose reading is missing (calc.js plantFigs): its metres are the costing file's, and its name had an answer or it has no price
    rows.push(r);
    if (!P) { r.gap = 'no picks'; continue; }
    // the loom-day's head group -> its fabric for this basis (Divyam, 10 Nov 2026: a head group is the quality, so one link
    // covers every style name in it). Without a head-group link, each style name on the loom-day is looked up on its own; the
    // picks cannot be split between styles, so a loom-day whose styles lead to different outcomes is a gap of its own (case 18)
    const outs = new Set();
    let gap = null;
    // the link is saved under the head group's Style-map name (hg0); its shown name is the linked fabric's (12 Nov 2026)
    const links = fcDayLinks(M, r, x.date);
    // Round GL1: a slot filled by a guess marks the row (r.guess = the first guess's id; every figure that adds it up is marked)
    const gl = links.find((l) => l && l.guess);
    if (gl) r.guess = gl.guess;
    for (const l of links) {
      if (!l) { gap = 'unlinked style'; break; }
      const want = basis === FC_ASSOLD ? fcLinkDefault(l.value) : basis;   // the record this loom-day is valued on
      const u = want === 'RFD' ? l.value.rfd : want === 'Greige' ? l.value.greige : null;
      outs.add(u != null ? 'u' + u + '|' + want : l.value.greige == null && l.value.rfd == null ? 'skip' : 'none');
    }
    if (!gap && !outs.size) gap = r.plant && r.hg === 'Unassigned' ? FC_PFNAME : 'unlinked style';
    if (!gap && outs.size > 1) gap = 'styles linked to different fabrics on one loom-day';
    if (!gap && outs.has('skip')) gap = 'not valued (link says so)';
    if (!gap && outs.has('none')) gap = `no ${basis === 'RFD' ? 'RFD' : 'greige'} record linked`;
    if (gap) { r.gap = gap; continue; }
    const [uidS, want] = [...outs][0].slice(1).split('|');
    const uid = +uidS;
    r.fabric = uid; r.basis = want;
    const f = fcFabricAt(M, uid, x.date);
    if (!f || f.status == null) { r.gap = 'fabric not in the masters on this day'; continue; }   // before its first entry (case 32), or undone
    if (f.status === 'retired') { r.gap = 'retired fabric still linked'; continue; }
    if ((want === 'RFD') !== (f.finish === 'RFD')) { r.gap = `linked ${want === 'RFD' ? 'RFD' : 'greige'} record is now ${f.finish || 'blank'}`; continue; }   // review 9
    const ppi = fcNum(f.ppi);
    if (!ppi) { r.gap = 'no PPI'; continue; }
    r.metres = r.plant && x.metres > 0 ? x.metres : P / ppi;
    const pm = fcPerMetre(M, f, x.date);
    if (pm.missing.length) { r.gap = pm.missing.includes('sale rate') ? 'no sale rate in force' : 'no yarn cost: ' + pm.missing.join(', '); continue; }
    r.sale0 = r.metres * pm.sale;   // Round A7: before the folding shortage (woven metres); r.sale and r.real are on folded metres
    r.real0 = r.metres * pm.real;
    r.price = pm.price; r.vat = pm.vat; r.pv0 = r.metres * pm.k * pm.price;   // MB4: the billed price, its vatav, and the part of sale value that moves with the price (before the folding shortage)
    r.spm = pm.sale; r.rpm = pm.real; r.ppi = ppi;   // Round E2: A grade's sale value and realisation a metre, and the PPI (a B grade metre's value)
    const sr = snull ? null : fcSOf(S, r);
    if (sr == null) { r.gap = 'no folding shortage yet'; r.sale0 = r.real0 = null; continue; }
    r.sale = r.sale0 * (1 - sr); r.real = r.real0 * (1 - sr); r.fmetres = r.metres * (1 - sr); r.s = sr;
  }
  // B grade on every row of a costed day (gap rows too). Round A9 (Divyam, 26 Nov 2026, point 10): the old per pick basis's
  // cost and profit are gone (no screen used them since Round A4); `costed` says a priced row is on a costed day, which the
  // loom cost basis and Coverage's "priced and costed" need. Round E2: r.bm = the loom's own register metres (its share by
  // picks); r.bcharge is the rupee charge of the method before E2, kept for inp.e2 === false only.
  for (const r of rows) {
    const c = cost.get(r.date), b = bday.get(r.date);
    if (!c || !b || !r.picks) continue;
    const k = r.date + '|' + r.loom;
    const share = picksOf.get(k) ? r.picks / picksOf.get(k) : 1;
    r.bm = (bReg.get(k) || 0) * share;
    if (legacy) {
      r.bleg = true; r.bcharge = r.bm * b.rate + r.picks * b.spread;
      r.bnote = !b.reg ? 'no B grade register for the day: its B grade is spread over all picks' : null;
      if (r.gap) { r.bcharge_gap = r.bcharge; r.bcharge = null; continue; }
    } else {
      r.bnote = !b.reg ? 'no B grade register for the day: the costing\'s B grade metres are spread over the priced loom-days by picks' : null;
      if (r.gap) continue;
    }
    r.costed = true;
  }
  fcBSpread(rows, bday);
  rows.bday = bday;
  rows.lday = inp.running ? fcLoomCost(rows, cost, inp.running, picksOf, inp) : null;
  // Round A7: each row's B grade picks and cut piece share (fcAfoldParts, the same helper as Folded cost per pick by quality, so
  // the two can never differ), on the days that have a loom cost and folding figures; then its A-grade folded picks at s
  const fold = inp.fold || {}, L = rows.lday || {};
  const okDay = (d) => L[d] && L[d].per != null && fold[d] && typeof fold[d].C === 'number' && isFinite(fold[d].C);
  const parts = fcAfoldParts(rows.filter((r) => r.lc && okDay(r.date)), inp.reg, fold);
  for (const [r, q] of parts) { r.afC = q.C; if (!r.synth) r.afB = q.B; }   // LD: a loom with no fabric record has its cut piece share too (the brief's cost_lf); no afB, so no A-grade folded picks of its own (fcRowAtS)
  rows.s = snull ? null : S;
  // Round E2: each B grade metre's value. inp.bfc = fcBFold's figures (worked on Actual, call 1), or inp.bdate = work them from
  // these rows (their costing is Actual) as at that day, at inp.s (inp.sprev: last month's quality figures). Neither (the
  // approvals impact preview, a run before E2): B grade is not valued below the A rate.
  if (!legacy && (inp.bfc || inp.bdate)) fcBSet(rows, inp.bfc || fcBFold(rows, inp.reg, fold, snull ? null : S, inp.bdate, inp.sprev));
  for (const r of rows) fcRowAtS(r, S);
  return rows;
}
// ---- Round E2 (Divyam, 29 Nov 2026, call 3, "for now; he will revisit it"): the B grade metres the register cannot pin to a
// loom of the day (bday's um) are spread over the day's priced loom-days (rows with no gap) by picks. One function, so the
// rule is easy to change. Each costed row gets r.bmv = its own metres (r.bm) + its share of the spread (r.bsp).
// Round GL1 (guessed links design 2.4): a row priced on a guessed link takes no share of the spread (r.bsp 0; its own register
// metres are valued as on any link), and its picks are not in the day's total, so every approved row's share is exactly as
// with no guess.
function fcBSpread(rows, bday) {
  const P = new Map();
  for (const r of rows) if (r.costed && !r.gap && r.picks > 0 && !r.guess) P.set(r.date, (P.get(r.date) || 0) + r.picks);
  for (const r of rows) {
    if (!r.costed || r.gap) continue;
    const b = bday.get(r.date), p = P.get(r.date);
    r.bsp = !r.guess && b && b.um > 0 && p > 0 ? b.um * r.picks / p : 0;
    r.bmv = (r.bm || 0) + r.bsp;
  }
}
// ---- Round E2 (design section 2; call 1: always on Actual; call 4: the fallbacks). The folded cost per pick a B grade metre
// is valued at: each quality's (head group × width) own month-to-date folded cost per pick (fcFoldByQuality: loom cost ÷
// A-grade folded picks, no B grade) as at `date`, at the quality figures s; for a quality with none (the first days of a
// month), its figure of last month (at sprev, as closed or held, else s), named; else the floor's month to date (Both widths), named;
// else none (a gap with its next step). rows: fcAnalyse rows on Actual (with rows.lday), from the 1st of last month.
// → {date, m0, by: {key: pp}, last: {key: pp}, floor: pp | null, why}
function fcBFold(rows, reg, fold, s, date, sprev) {
  const out = {date: date || null, m0: null, by: {}, last: {}, floor: null, why: null};
  if (!date) { out.why = 'no day to work the folded cost on'; return out; }
  if (!fcSOk(s)) { out.why = 'no folding shortage yet'; return out; }
  const m0 = date.slice(0, 7) + '-01', [y, m] = date.slice(0, 7).split('-').map(Number);
  const p0 = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`, pEnd = fcAddDays(m0, -1);
  out.m0 = m0;
  const keep = (F, o) => { if (F) for (const g of F.groups) if (typeof g.pp === 'number' && isFinite(g.pp)) o[g.key] = g.pp; return F; };
  const F = keep(fcFoldByQuality(rows, reg, fold, s, m0, date), out.by);
  keep(fcFoldByQuality(rows, reg, fold, fcSOk(sprev) ? sprev : s, p0, pEnd), out.last);
  out.floor = F && F.all && typeof F.all.pp === 'number' && isFinite(F.all.pp) ? F.all.pp : null;
  if (!Object.keys(out.by).length && !Object.keys(out.last).length && out.floor == null) out.why = 'no folded cost per pick yet this month or last';
  return out;
}
// The figure one row's B grade is valued at (paise per A-grade folded pick), with its source: 'own' (its quality, month to
// date), 'last' (its quality's figure last month), 'floor' (the floor's month to date × its PPI); null = a gap.
function fcBFoldOf(bfc, r) {
  if (!bfc) return {pp: null, src: null, why: 'no folded cost per pick yet'};
  const k = r.hg + '|' + r.width;
  if (k in bfc.by) return {pp: bfc.by[k], src: 'own'};
  if (k in bfc.last) return {pp: bfc.last[k], src: 'last'};
  if (bfc.floor != null) return {pp: bfc.floor, src: 'floor'};
  return {pp: null, src: null, why: bfc.why || 'no folded cost per pick yet this month or last'};
}
// Sets each costed row's B grade valuation from fcBFold's figures (in place): r.bv (valued), r.bfcpm = the folded cost a metre
// (₹) = paise per pick × the row's PPI ÷ 100, r.bsrc its source, r.bwhy the reason it has none, r.bg0 the rupees its B grade
// gives up (null: none to value it at). fcRowAtS then values it.
function fcBSet(rows, bfc) {
  for (const r of rows || []) {
    if (r.bmv == null || r.ppi == null) continue;
    const f = fcBFoldOf(bfc, r);
    r.bv = true; r.bsrc = f.src; r.bwhy = f.why || null;
    r.bfcpm = typeof f.pp === 'number' && isFinite(f.pp) ? f.pp * r.ppi / 100 : null;
    r.bg0 = r.bfcpm == null ? null : r.bmv * Math.max(0, r.rpm - r.bfcpm);   // what its B grade gives up (it does not depend on s)
  }
  return rows;
}
const FC_BGAP = 'no folded cost for its B grade yet';
// Round E2 push 2 (design call 4: a figure from last month or the floor's is named; a gap names its reason): how a set of
// rows' B grade was valued, for the line under the Realisation tiles. Priced rows only. → {m (B grade metres valued), give
// (₹ below A grade's rate), ld (loom-days with B grade valued), last / floor (the qualities, 'head group width cm', valued at
// last month's figure / the floor's month to date), gap_ld and gap_why (FC_BGAP rows), nov_ld (priced loom-days on a day
// with no costing yet: B grade not valued), leg (a run on the method before E2)}
function fcBSrc(rows) {
  const o = {m: 0, give: 0, ld: 0, last: [], floor: [], gap_ld: 0, gap_why: null, nov_ld: 0, leg: false};
  const ld = new Set(), gl = new Set(), nv = new Set(), L = new Set(), F = new Set();
  for (const r of rows || []) {
    const k = r.date + '|' + r.loom;
    if (r.bleg) { o.leg = true; continue; }
    if (r.gap === FC_BGAP) { gl.add(k); o.gap_why = o.gap_why || r.bwhy || null; continue; }
    if (r.gap) continue;
    if (!r.costed) { nv.add(k); continue; }
    if (!(r.bv && r.bmv > 0)) continue;
    o.m += r.bmv; o.give += r.bgive || 0; ld.add(k);
    const q = `${r.hg} ${r.width} cm`;
    if (r.bsrc === 'last') L.add(q); else if (r.bsrc === 'floor') F.add(q);
  }
  o.ld = ld.size; o.gap_ld = gl.size; o.nov_ld = nv.size; o.last = [...L].sort(); o.floor = [...F].sort();
  return o;
}
// Round E2 push 2: the words of the line under the Realisation tiles (fxBNote), from fcBSrc's figures B, the day as shown and
// the role's next step for a missing costing day (nxt). Each next step belongs to its own case; with nothing missing, "nothing
// to do". null on a legacy run.
function fcBWords(B, day, nxt) {
  if (!B || B.leg) return null;
  const q = (L) => L.length > 3 ? `${L.slice(0, 3).join(', ')} and ${L.length - 3} more` : L.join(', '), pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const rs = (x) => (x < 0 && Math.round(Math.abs(x)) > 0 ? '−₹' : '₹') + Math.round(Math.abs(x)).toLocaleString('en-IN');
  const parts = [], next = [];
  if (B.ld) parts.push(`${Math.round(B.m).toLocaleString('en-IN')} m on ${pl(B.ld, 'loom-day', 'loom-days')}, each metre worth the lower of its quality's cost a metre this month and A grade's realisation a metre: ${rs(B.give)} below A grade's rate, taken off sale value and realisation`);
  else if (!B.gap_ld && !B.nov_ld) parts.push('no B grade metres on the priced loom-days');
  if (B.last.length) parts.push(`${q(B.last)} at last month's cost a metre (no figure of its own this month yet)`);
  if (B.floor.length) parts.push(`${q(B.floor)} at the whole floor's cost this month (no figure of its own this month or last)`);
  if (B.gap_ld) { parts.push(`${pl(B.gap_ld, 'loom-day', 'loom-days')} left out: ${B.gap_why || FC_BGAP}`); next.push('see Coverage on this tab'); }
  if (B.nov_ld) { parts.push(`${pl(B.nov_ld, 'priced loom-day', 'priced loom-days')} on a day with no costing yet: B grade counted as A grade for now, valued once the costing is in`); next.push(nxt); }
  if (!next.length) next.push('nothing to do; the Sale value tile\'s Working shows one loom-day\'s B grade step');
  return `B grade, ${day}: ${parts.join('; ')}. Next: ${next.join('; ')}.`;
}
// ---- Round A7 (Divyam, 25 Nov 2026, answers 1 b, 2 a and 2): which folding shortage s a screen uses.
// fd: foldDays(costing days, register, register days, up to) from calc.js, oldest first: each day {date, why, mtd} (mtd = the
// month to date up to it, days missing a figure left out). The date chip's day: its own month-to-date figure when the day has
// its figures; otherwise the latest earlier day that has (last month's final figure in a new month), named (fallback). No
// figure at all = null with the reason (realisation is then a gap, never valued without it).
// → {s, at (the day the figure is as at), fallback, why}
function fcShortAt(fd, date) {
  const L = (fd || []).filter((x) => x.date <= date && !x.why && typeof x.mtd === 'number' && isFinite(x.mtd));
  if (!L.length) return {s: null, at: null, fallback: false, why: 'no folding shortage yet'};
  const e = L[L.length - 1];
  return {s: e.mtd, at: e.date, fallback: e.date !== date, why: null};
}
// A period from..to (answer 2): within one month, that month's figure (the date chip's month as at the date chip's day, an
// earlier month its final figure); across months, Σ (month m's figure × the period's production picks in m) ÷ the period's
// production picks of the months that have a figure; a month with no figure is left out and named (out); none = null.
// picks: {date: production picks} of the costing days. → {s, at, fallback, why, months: [{m, s, at, P}], out: [m]}
function fcShortPeriod(fd, from, to, chip, picks) {
  const ym = (d) => String(d).slice(0, 7), cm = ym(chip), ms = [];
  for (let d = from; d <= to; d = fcAddDays(d, 1)) if (!ms.includes(ym(d))) ms.push(ym(d));
  const fig = (m) => m === cm ? fcShortAt(fd, chip) : (() => { const L = (fd || []).filter((x) => ym(x.date) === m && !x.why && typeof x.mtd === 'number' && isFinite(x.mtd)); return L.length ? {s: L[L.length - 1].mtd, at: L[L.length - 1].date, fallback: false} : {s: null}; })();
  if (ms.length === 1) { const f = fig(ms[0]); return Object.assign({months: [], out: []}, f, f.s == null ? {why: f.why || 'no folding shortage for ' + ms[0]} : {}); }
  const months = [], out = [];
  for (const m of ms) {
    const f = fig(m); let P = 0;
    for (const [d, p] of Object.entries(picks || {})) if (ym(d) === m && d >= from && d <= to && typeof p === 'number' && isFinite(p)) P += p;
    if (f.s == null || !(P > 0)) { if (f.s == null) out.push(m); continue; }
    months.push({m, s: f.s, at: f.at, fallback: !!f.fallback, P});
  }
  const T = months.reduce((a, x) => a + x.P, 0);
  if (!(T > 0)) return {s: null, at: null, fallback: false, why: 'no folding shortage for the period', months, out};
  return {s: months.reduce((a, x) => a + x.s * x.P, 0) / T, at: null, fallback: months.some((x) => x.fallback), why: null, months, out, weighted: true};
}
// ---- Round A10 (Divyam, 26 Nov 2026, D0–D3; design 2026-11-27_folding-shortage-design.md): each quality's own folding %.
// A quality (its head group's Style-map name, hg0, across both widths: D2) = Σ (each day's own plant shortage s_d × the
// quality's loom picks that day) ÷ Σ its loom picks, over the costing days of the month up to the day that have a figure (D3:
// loom picks as they are, not scaled to costing picks). It is used once the quality ran on FC_FQ_MIN of those days (a day on
// either width counts once; D1); before that its own final figure from last month (when it met the same guard there), then
// the plant's month to date as at the day (fcShortAt, the latest earlier day's when the day has none). Each is named (src).
// Round E1 (audit H1, Divyam 29 Nov 2026): the guard is the Settings tab's fold_own_min_days (7 when the round was built).
const FC_FQ_MIN = () => LIM('fold_own_min_days');
// The quality a loom-day or row belongs to (its Style-map name), or null with no head group (Unassigned: the plant's figure)
const fcQKey = (x) => { if (!x || x.hg === 'Unassigned') return null; const k = x.hg0 || x.hg; return k && k !== 'Unassigned' ? String(k) : null; };
// s is one number (one figure for every row, as before Round A10, and the engine's older tests) or a map from fcShortQ /
// fcShortQPeriod ({by: {quality: {s, …}}, ps: the plant's figure for a row with no quality of its own}).
const fcSOk = (s) => typeof s === 'number' ? isFinite(s) : !!(s && typeof s === 'object' && typeof s.ps === 'number' && isFinite(s.ps));
function fcSOf(s, r) {
  if (typeof s === 'number') return isFinite(s) ? s : null;
  if (!fcSOk(s)) return null;   // a map with no plant figure is not used at all (numbers review)
  const q = fcQKey(r), e = q != null && s.by ? s.by[q] : null;
  return e && typeof e.s === 'number' && isFinite(e.s) ? e.s : typeof s.ps === 'number' && isFinite(s.ps) ? s.ps : null;
}
const fcPrevMonth = (m) => { const [y, n] = String(m).split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };
// One month's own figures, up to `upto`: per quality its Σ s_d × picks, its picks on days with a figure (pf), the days it ran
// with one (n), its loom picks in the month (picks), widths and names; and the month's loom picks (lp), costing picks (cp) and
// Unassigned loom picks (un) on the days with a figure (for the check line).
function fcQOwn(fd, loomdays, m, upto) {
  const sd = new Map(), cpd = new Map();
  for (const x of fd || []) if (String(x.date).slice(0, 7) === m && x.date <= upto && !x.why && typeof x.s === 'number' && isFinite(x.s)) { sd.set(x.date, x.s); cpd.set(x.date, typeof x.P === 'number' && isFinite(x.P) ? x.P : 0); }
  const by = {};
  let lp = 0, un = 0;
  for (const x of loomdays || []) {
    const d = String(x.date);
    if (d.slice(0, 7) !== m || d > upto) continue;
    const p = (x.fpicks || 0) / FC_PICKS_PER_INCH;
    if (!(p > 0)) continue;
    const q = fcQKey(x), f = sd.has(d);
    if (f) lp += p;
    if (q == null) { if (f) un += p; continue; }
    const o = by[q] || (by[q] = {num: 0, pf: 0, days: new Set(), picks: 0, ws: new Set(), names: new Set()});
    o.picks += p; o.ws.add(String(x.width)); if (x.hg) o.names.add(x.hg);
    if (f) { o.num += sd.get(d) * p; o.pf += p; o.days.add(d); }
  }
  for (const o of Object.values(by)) { o.own = o.pf > 0 ? o.num / o.pf : null; o.n = o.days.size; }
  return {by, lp, un, cp: [...cpd.values()].reduce((a, v) => a + v, 0), mdays: sd.size};
}
// fd: foldDays (each day's own s and P); loomdays: [{date, hg, hg0, width, fpicks}] (the loom data); date: the date chip's day.
// → {by: {quality: {s, src ('own' | 'own-last' | 'plant' | 'plant-earlier' | 'none'), n, own, picks, pf, ws, names, from, at}},
//    ps, plant (fcShortAt), at, fallback, why, date, m, lm, min, mdays, readd, diff, back, unas, lp, cp, key}
// readd = the qualities' figures used, re-added by their picks on the month's days with a figure (Unassigned picks at the
// plant's): the check line against the plant's month to date (diff). Nothing is forced to tie (D3).
// ---- MB3 (Divyam, 25 Dec 2026; rebuild spec 3.F): late folding must not move realisation or profit. Each quality's figure is worked over
// the last fold_own_days (45) costing days with a figure, ending on the day's held day (foldHeld, calc.js: the last day folding was
// within 0.1 day of normal), across month ends: Σ (each day's own plant shortage × the quality's loom picks that day) ÷ Σ its
// loom picks. Ran on fewer than FC_FQ_MIN of them: the plant's own over the same days, 1 − Σ (A + B + C) ÷ Σ production picks.
// It replaced the month to date and the "last month's own" fallback (Round A10), which stay only (a) while no day can say how
// far folding is behind (the first costing days; packs and test data made before MB3 carry no fbd) and (b) for the notice's
// like-for-like check of a day told under the old rule (opt.mtd).
// → the map of the old rule (below) with held: {day, forced, since, behind, from, n}; at = the held day; mdays = the days it is worked over.
function fcShortHeld(fd, loomdays, date, H, min) {
  const ds = fd.filter((x) => x.date <= H.day && !x.why && typeof x.s === 'number' && isFinite(x.s)).slice(-LIM('fold_own_days')), S = new Map(ds.map((x) => [x.date, x.s]));
  const cp = ds.reduce((a, x) => a + x.P, 0), ps = cp > 0 ? 1 - ds.reduce((a, x) => a + x.A + x.B + x.C, 0) / cp : null, acc = {}, by = {};
  let lp = 0, un = 0;
  for (const x of loomdays || []) {
    const d = String(x.date), p = (x.fpicks || 0) / FC_PICKS_PER_INCH, f = S.has(d);
    if (!(p > 0) || !(f || (d > H.day && d <= date))) continue;   // after the held day: only so that a quality new since then is named
    const q = fcQKey(x);
    if (f) lp += p;
    if (q == null) { if (f) un += p; continue; }
    const o = acc[q] || (acc[q] = {num: 0, pf: 0, days: new Set(), ws: new Set(), names: new Set()});
    o.ws.add(String(x.width)); if (x.hg) o.names.add(x.hg);
    if (f) { o.num += S.get(d) * p; o.pf += p; o.days.add(d); }
  }
  let num = 0, den = 0;
  const back = [];
  for (const [q, o] of Object.entries(acc)) {
    const n = o.days.size, own = o.pf > 0 ? o.num / o.pf : null, e = n >= min && own != null ? {s: own, src: 'own'} : {s: ps, src: ps != null ? 'plant' : 'none', at: H.day};
    by[q] = Object.assign(e, {n, own, num: o.num, picks: o.pf, pf: o.pf, late: !n, ws: [...o.ws].sort(), names: [...o.names].sort()});
    if (!(o.pf > 0)) continue;
    num += e.s * o.pf; den += o.pf;
    if (e.src !== 'own') back.push({q, src: e.src, pf: o.pf, n, names: e.names});
  }
  num += ps * un; den += un;
  const readd = ps != null && den > 0 ? num / den : null, m = String(date).slice(0, 7);
  return {by, ps, plant: {s: ps, at: H.day, fallback: false, why: null}, at: H.day, fallback: false, why: ps == null ? 'no folding shortage yet' : null, date, m, lm: fcPrevMonth(m), min, mdays: ds.length, readd, diff: readd != null ? readd - ps : null,
          back: back.sort((a, b) => b.pf - a.pf), unas: un, lp, cp, held: Object.assign({}, H, {from: ds.length ? ds[0].date : null, n: ds.length}), key: 'q|' + date};
}
function fcShortQ(fd, loomdays, date, opt) {
  const min = opt && opt.min > 0 ? opt.min : FC_FQ_MIN(), H = opt && opt.mtd ? null : foldHeld(fd, date);
  if (H) return fcShortHeld(fd, loomdays, date, H, min);
  const m = String(date).slice(0, 7), lm = fcPrevMonth(m);
  const plant = fcShortAt(fd, date), ps = plant.s;
  const cur = fcQOwn(fd, loomdays, m, date), prev = fcQOwn(fd, loomdays, lm, lm + '-31');
  const by = {};
  for (const q of new Set([...Object.keys(cur.by), ...Object.keys(prev.by)])) {
    const c = cur.by[q], l = prev.by[q], n = c ? c.n : 0, own = c ? c.own : null;
    const e = c && n >= min && own != null ? {s: own, src: 'own'}
      : l && l.n >= min && l.own != null ? {s: l.own, src: 'own-last', from: lm, nl: l.n}
      : ps != null ? {s: ps, src: plant.fallback ? 'plant-earlier' : 'plant', at: plant.at} : {s: null, src: 'none'};
    const z = c || l;
    by[q] = Object.assign(e, {n, own, num: c ? c.num : 0, picks: c ? c.picks : 0, pf: c ? c.pf : 0, ws: [...z.ws].sort(), names: [...z.names].sort()});
  }
  let num = 0, den = 0, bad = false;
  const back = [];
  for (const [q, c] of Object.entries(cur.by)) {
    if (!(c.pf > 0)) continue;
    const e = by[q];
    if (e.s == null) { bad = true; continue; }
    num += e.s * c.pf; den += c.pf;
    if (e.src !== 'own') back.push({q, src: e.src, pf: c.pf, n: e.n, names: e.names});
  }
  if (cur.un > 0) { if (ps == null) bad = true; else { num += ps * cur.un; den += cur.un; } }
  const readd = !bad && den > 0 ? num / den : null;
  return {by, ps, plant, at: plant.at, fallback: plant.fallback, why: plant.why, date, m, lm, min, mdays: cur.mdays, readd, diff: readd != null && ps != null ? readd - ps : null,
          back: back.sort((a, b) => b.pf - a.pf), unas: cur.un, lp: cur.lp, cp: cur.cp, key: 'q|' + date};
}
// A period from..to (design section 3): within one month, that month's map (the date chip's month as at the date chip's day,
// an earlier month as at its last day with a figure); across months, per quality Σ (its month m figure × its loom picks of
// the period in m) ÷ its loom picks of the period, the months with no figure left out (as fcShortPeriod, which gives the
// plant's period figure, ps); a quality that wove nothing in the period takes ps. → a map as fcShortQ (weighted: true,
// months, out), or {by: {}, ps: null, why} when there is no figure.
// MB3 (rebuild spec 3.F, point 5): a month closes on the first caught-up day on or after its last costing day, up to the date chip's day (the
// figure as at that day; November 2026: 7 Dec); until then, and for the date chip's own month, the figure held as at the date chip's day.
function fcMonthAt(fd, m, chip) {
  if (m >= String(chip).slice(0, 7)) return {at: chip, closed: false};
  const L = fd.filter((x) => x.date <= chip && !x.why), last = L.filter((x) => x.date.slice(0, 7) === m).pop();
  if (!last) return null;
  const c = L.find((x) => x.date >= last.date && foldCaught(x));
  return c ? {at: c.date, closed: true} : {at: chip, closed: false};
}
function fcHeldPeriod(fd, loomdays, from, to, chip, picks, opt) {
  const ym = (d) => String(d).slice(0, 7), Q = {}, months = [], out = [], ms = [];
  for (let d = from; d <= to; d = fcAddDays(d, 1)) if (!ms.includes(ym(d))) ms.push(ym(d));
  const fig = (m) => { const a = fcMonthAt(fd, m, chip), q = a && fcShortQ(fd, loomdays, a.at, opt); return q && q.ps != null ? (Q[m] = Object.assign(q, {month: m, closed: a.closed})) : null; };
  if (ms.length === 1) return {Q: fig(ms[0]), P: {s: null, at: null, fallback: false, why: 'no folding shortage for ' + ms[0], months, out}};
  for (const m of ms) {
    const q = fig(m); let P = 0;
    for (const [d, p] of Object.entries(picks || {})) if (ym(d) === m && d >= from && d <= to && typeof p === 'number' && isFinite(p)) P += p;
    if (!q) out.push(m); else if (P > 0) months.push({m, s: q.ps, at: q.at, closed: q.closed, now: foldNow(q.held), fallback: false, P});
  }
  const T = months.reduce((a, x) => a + x.P, 0);
  return {Q, P: T > 0 ? {s: months.reduce((a, x) => a + x.s * x.P, 0) / T, at: null, fallback: false, why: null, months, out, weighted: true} : {s: null, at: null, fallback: false, why: 'no folding shortage for the period', months, out}};
}
function fcShortQPeriod(fd, loomdays, from, to, chip, picks, opt) {
  const H = !(opt && opt.mtd) && foldHeld(fd, chip) ? fcHeldPeriod(fd, loomdays, from, to, chip, picks, opt) : null;
  if (H && H.Q && H.Q.by) return H.Q;   // within one month
  const P = H ? H.P : fcShortPeriod(fd, from, to, chip, picks), ym = (d) => String(d).slice(0, 7), cm = ym(chip);
  if (P.s == null) return {by: {}, ps: null, plant: P, why: P.why, months: P.months || [], out: P.out || [], key: 'qp|' + from + '|' + to};
  if (!P.weighted) return fcShortQ(fd, loomdays, ym(from) === cm ? chip : P.at, opt);
  const months = P.months.map((x) => ({m: x.m, Q: H ? H.Q[x.m] : fcShortQ(fd, loomdays, x.m === cm ? chip : x.at, opt)})), acc = {};
  for (const x of loomdays || []) {
    const d = String(x.date), mo = months.find((y) => y.m === ym(d));
    if (d < from || d > to || !mo) continue;
    const p = (x.fpicks || 0) / FC_PICKS_PER_INCH, q = fcQKey(x);
    if (!(p > 0) || q == null) continue;
    const s = fcSOf(mo.Q, x);
    if (s == null) continue;
    const o = acc[q] || (acc[q] = {num: 0, p: 0, months: {}, ws: new Set(), names: new Set()});
    o.num += s * p; o.p += p; o.ws.add(String(x.width)); if (x.hg) o.names.add(x.hg);
    const e = mo.Q.by[q], k = o.months[mo.m] || (o.months[mo.m] = {m: mo.m, s, src: e ? e.src : 'plant', p: 0});
    k.p += p;
  }
  const by = {};
  for (const [q, o] of Object.entries(acc)) by[q] = {s: o.num / o.p, src: 'period', months: Object.values(o.months), picks: o.p, ws: [...o.ws].sort(), names: [...o.names].sort()};
  return {by, ps: P.s, plant: P, weighted: true, months: P.months, out: P.out, fallback: P.fallback, at: null, why: null, key: 'qp|' + from + '|' + to};
}
// Target profit per pick (design section 3): the target picks' own folding %, s_T = Σ (each loom-day's target picks × its
// quality's figure) ÷ Σ target picks, over the loom-days that wove (target picks = its picks + the extra picks at the target
// effective RPM, extra(r); a loom-day with no target adds no extra picks). s a number: that number. → {s, tp} or {s: null}.
function fcShortT(rows, extra, s) {
  if (typeof s === 'number') return {s: isFinite(s) ? s : null, tp: null};
  if (!fcSOk(s)) return {s: null, tp: null};
  let num = 0, tp = 0;
  for (const r of rows || []) {
    const p = r.synth ? (r.lpicks || 0) : (r.picks || 0);
    if (!(p > 0)) continue;
    const e = extra ? extra(r) : 0, t = p + (typeof e === 'number' && isFinite(e) ? Math.max(0, e) : 0), v = fcSOf(s, r);
    if (v == null) continue;
    num += t * v; tp += t;
  }
  return tp > 0 ? {s: num / tp, tp} : {s: s.ps, tp: 0};
}
// Round A7: one row at the folding shortage s (in place). Realisation, sale value and both profits follow s; A-grade folded
// picks = picks × (1 − s) − its B grade picks − its share of the day's cut piece picks (null without the day's folding
// figures). A row valued before s (r.real0) is the only one that changes.
// Round A10: s a number or a map (fcSOf: the row's quality's own figure); a map with no figure for the row leaves it a gap.
// Round E2 (design section 2): a valued row (r.bv) gives up, on each of its B grade metres (r.bmv), A grade's realisation a
// metre less the folded cost a metre, when that is above 0: r.bgive = r.bg0 = r.bmv × max(0, r.rpm − r.bfcpm) (fcBSet). So a B grade metre's
// sale value = the lower of (yarn + the folded cost a metre) and A grade's net sale rate; its realisation = the lower of the
// folded cost a metre and A grade's; it earns no profit, and is never worth more than A grade. Sale value and realisation
// are on every folded metre at A grade's rate, less r.bgive; profit = realisation − loom cost (no B grade on the cost side).
// A valued row with B grade metres and no folded cost to value them at is a gap (FC_BGAP, with its reason r.bwhy), never ₹0.
// A row of the method before E2 (r.bleg) keeps profit = realisation − loom cost − its own B grade (r.bcharge).
function fcRowAtS(r, s0) {
  const s = fcSOf(s0, r);
  r.afold = r.afB != null && s != null ? r.picks * (1 - s) - r.afB - r.afC : null;
  if (r.real0 == null) return r;
  if (r.gap === FC_BGAP) { r.gap = null; if (r.lcb != null) { r.lcost = r.lcb; r.lcost_gap = null; r.profit_lc = 0; r.lcb = null; } }   // re-valued (fcAtS with other figures)
  if (s == null) { r.s = null; r.sale = r.real = r.fmetres = r.bgive = null; if (r.profit_lc != null) { r.lcost_gap = r.lcost; r.lcost = r.profit_lc = null; } r.gap = r.gap || 'no folding shortage yet'; return r; }
  r.s = s; r.sale = r.sale0 * (1 - s); r.real = r.real0 * (1 - s); r.fmetres = r.metres * (1 - s);
  r.bgive = null;
  if (r.bv && !r.gap && r.bmv > 0) {
    if (r.bg0 == null) {
      r.sale = r.real = null; r.gap = FC_BGAP;
      if (r.profit_lc != null) { r.lcb = r.lcost; r.lcost_gap = r.lcost; r.lcost = r.profit_lc = null; }
      return r;
    }
    r.bgive = r.bg0;
    r.sale -= r.bgive; r.real -= r.bgive;
  } else if (r.bv && !r.gap) r.bgive = 0;
  if (r.profit_lc != null) r.profit_lc = r.real - r.lcost - (r.bleg ? r.bcharge : 0);
  return r;
}
// Round A7: the same rows at another folding shortage (a card whose period crosses a month: the picks-weighted s, design
// answer 2). Copies, so the cached rows stay as they are; lday and bday ride along. s: a number or (Round A10) a map.
// Round E2: bfc (fcBFold's figures) re-values the copies' B grade first (the realisation notice and the brief work each day at
// its own figures); left out, each row keeps the valuation it has.
function fcAtS(rows, s, bfc) {
  const out = (rows || []).map((r) => Object.assign({}, r));
  if (bfc) fcBSet(out, bfc);
  for (const r of out) fcRowAtS(r, s);
  out.lday = rows.lday; out.bday = rows.bday; out.s = s;
  return out;
}
// Round A7: the B grade picks and the cut piece share of each row, as Folded cost per pick by quality has always worked them
// (one helper for both). R: the rows of the days wanted (each with r.lc, synth rows included: they carry picks but no B
// grade); reg: [{date, loom, m, ppi}]; fold: {date: {C, w}}. B grade picks = the register metres × the quality's PICK (else
// the floor's), shared over the loom's fabric records by picks; what cannot be pinned to a loom of the day is spread over the
// day's fabric-record picks. Cut piece share = the day's cut piece picks × its picks ÷ the day's picks. → Map(row → {B, C}).
function fcAfoldParts(R, reg, fold) {
  const P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0), use = new Set(R.map((r) => r.date));
  const byLd = new Map(), dayP = new Map(), dayB = new Map();
  for (const r of R) { const k = r.date + '|' + r.loom; if (!byLd.has(k)) byLd.set(k, []); byLd.get(k).push(r); dayP.set(r.date, (dayP.get(r.date) || 0) + P(r)); if (!r.synth) dayB.set(r.date, (dayB.get(r.date) || 0) + P(r)); }
  const bp = new Map(), spread = new Map();
  for (const e of reg || []) {
    if (!use.has(e.date) || !(typeof e.m === 'number' && isFinite(e.m))) continue;
    const pick = typeof e.ppi === 'number' && e.ppi > 0 ? e.ppi : fold[e.date].w, b = e.m * (pick || 0), rs = (byLd.get(e.date + '|' + e.loom) || []).filter((r) => !r.synth && P(r) > 0);
    const lp = rs.reduce((a, r) => a + P(r), 0);
    if (lp > 0) for (const r of rs) bp.set(r, (bp.get(r) || 0) + b * P(r) / lp); else spread.set(e.date, (spread.get(e.date) || 0) + b);
  }
  const out = new Map();
  for (const r of R) {
    const p = P(r), dp = dayP.get(r.date) || 0, db = r.synth ? 0 : dayB.get(r.date) || 0;
    out.set(r, {B: (bp.get(r) || 0) + (db > 0 ? (spread.get(r.date) || 0) * p / db : 0), C: dp > 0 ? fold[r.date].C * p / dp : 0});
  }
  return out;
}
// ---- The loom cost basis. Round Y (23 Nov 2026) built it; Round A3 (Divyam, 24 Nov 2026) is its method now, the only profit:
// each costed day's cost on the chosen basis (Round B2; its pool, OPEX + cut piece loss, POWER with the 0.02 ₹/pick correction
// taken off, as it is since Round A5) is split in four and charged to the
// loom-days that made it:
//   1. the compressor (the exact day's Power (Compressor) rupees, never borrowed from another day) by air: each loom's air in
//      the day (CFM × run minutes, ft³) × the day's compressor ₹ per ft³ (its rupees ÷ the air of every loom with a CFM reading);
//   2. the rest of POWER (POWER less the compressor), per pick: the same paise on every pick of the day;
//   3. the cut piece loss, per pick, in the same paise;
//   4. every other head (OPEX less POWER and cut piece loss) ÷ the looms running (run minutes > 0, as Break-even) = per loom.
// A day whose compressor rupees cannot be split by air (no reading that day, more than the POWER line, or no loom with a CFM
// reading) charges the whole of POWER per pick (L.nocomp); with no POWER line at all, POWER cannot be told apart from the
// other heads and stays with them (per loom). A loom-day split across
// head groups (a changeover) shares its loom's parts 1 and 4 by its picks. A loom that ran with no reading of its air, on a day
// with a compressor, gets no loom cost profit ('no CFM reading for the loom', counted in Coverage, never ₹0). A loom that ran
// and is not priced (no link, no rate, no picks, or no fabric record) leaves its loom cost not recovered (lcost_gap, U), never
// put into a priced row. B grade is the loom's own, as before. Round E2 (29 Nov 2026): B grade is no longer on the cost side; it
// is valued in sale value (fcRowAtS), so profit = realisation − loom cost, and the day's loom cost = its pool (OPEX + cut piece loss).
// running: {date: [{loom, width, hg, hg0, air, picks}] | [loom]}; air: ft³ (null with no CFM reading); picks: the loom data's
// picks (fabric picks ÷ 39.37), for a loom with no fabric record. inp.comp: {date: compressor rupees}.
// Returns {date: {pool, total, pw, comp, cut, other, n, per, pp, rate, air, nocomp, unrec, unrec_ld, nopick_ld, why}};
// sets lcost and its parts lc {loom, comp, pick} / profit_lc (priced rows), lcost_gap (the rest), lrun.
function fcLoomCost(rows, cost, running, picksOf, inp) {
  const lday = {}, byLd = new Map(), comp = inp.comp || {};
  for (const r of rows) { const k = r.date + '|' + r.loom; if (!byLd.has(k)) byLd.set(k, []); byLd.get(k).push(r); }
  const inRange = (d) => (!inp.from || d >= inp.from) && (!inp.to || d <= inp.to);
  for (const [d, c] of cost) {
    if (!c || !inRange(d)) continue;
    const pool = c.base * c.afold * 1e5, raw = running[d];
    const L = {pool, total: pool, bnet: c.bnet, pw: c.pw, comp: null, cut: c.cut, other: null, n: null, per: null, pp: null, rate: null, air: null, nocomp: false,
               unrec: 0, unrec_ld: 0, nopick_ld: 0, noair_ld: 0, why: null};
    lday[d] = L;
    if (!Array.isArray(raw)) { L.why = 'no loom data for the day'; continue; }
    if (!rows.some((r) => r.date === d)) { L.why = 'no fabric data for the day'; continue; }   // the fabric records lag the loom data: a gap, not the whole day as not recovered
    const lm = new Map();   // one entry per loom (a changeover loom-day has one entry per head group in the loom data)
    for (const y of raw) {
      const x = typeof y === 'object' && y ? y : {loom: y}, key = String(x.loom);
      if (!lm.has(key)) lm.set(key, {loom: x.loom, width: x.width, hg: x.hg, hg0: x.hg0, air: null, picks: 0});
      const o = lm.get(key);
      if (typeof x.air === 'number' && isFinite(x.air) && x.air > 0) o.air = (o.air || 0) + x.air;
      if (typeof x.picks === 'number' && isFinite(x.picks)) o.picks += x.picks;
      if (x.plant) o.plant = true;
    }
    const looms = [...lm.values()];
    L.n = looms.length;
    if (!L.n) { L.why = 'no loom ran'; continue; }
    // the parts of the day's cost
    const cr = typeof comp[d] === 'number' && isFinite(comp[d]) ? comp[d] : null;
    L.air = looms.reduce((a, x) => a + (x.air || 0), 0);
    if (cr != null && cr > 0 && L.pw != null && cr <= L.pw && L.air > 0) { L.comp = cr; L.rate = cr / L.air; } else { L.comp = 0; L.nocomp = true; }
    const pw = L.pw != null ? L.pw : 0;
    L.other = pool - L.cut - pw;
    const pickPool = pw - L.comp + L.cut;
    let Ptot = 0;
    for (const r of rows) if (r.date === d) Ptot += r.picks || 0;
    for (const x of looms) if (!byLd.has(d + '|' + x.loom)) Ptot += x.picks || 0;
    // no fabric record with picks: no row carries the day's B grade (fcAnalyse charges it over the picks), so it goes per loom too.
    // Round E2: B grade is off the cost side, so only the method before E2 (a legacy run) still carries it per loom here
    L.bper = inp.e2 === false && !(rows.bday && rows.bday.has(d)) ? L.bnet : 0;
    if (Ptot > 0) { L.pp = pickPool / Ptot; L.per = (L.other + L.bper) / L.n; } else { L.pp = 0; L.per = (L.other + L.bper + pickPool) / L.n; }   // no picks woven at all: the whole day per loom
    // MB4: what a loom's share holds that runs whether it weaves or not: the other heads less warping, transport and packing. null: the day's lines or its POWER line are not there, so the two cannot be told apart
    L.fix = c.stop != null && L.pw != null && Ptot > 0 ? (L.other - c.stop) / L.n : null;
    L.pick = pickPool; L.ptot = Ptot;   // Round A6: the picks the per pick part is shared over (fcTargetFoldByQuality takes each row's cut piece share off)
    const ran = new Set(looms.map((x) => String(x.loom)));
    for (const x of looms) {
      const k = d + '|' + x.loom, rs = byLd.get(k) || [], P = picksOf.get(k) || 0;
      // MB2: a loom with a shift's reading missing has no air for that shift, so its loom cost is not known for the day, as with no CFM reading at all; the air it has is still charged
      const noAir = !L.nocomp && (!(x.air > 0) || !!x.plant), cpart = L.nocomp || !(x.air > 0) ? 0 : x.air * L.rate;
      let u = 0;
      if (!rs.length) {   // ran in the loom data, no fabric record (D2): its whole loom cost is not recovered
        const lp = x.picks || 0, lc = L.per + cpart + lp * L.pp;
        rows.push({date: d, loom: x.loom, width: String(x.width ?? ''), hg: x.hg || 'Unassigned', hg0: x.hg0 || x.hg || 'Unassigned', styles: [], picks: 0, lpicks: lp, metres: null, fabric: null, basis: null,
                   sale: null, real: null, bcharge: null, costed: false, gap: lp > 0 ? 'no fabric record' : 'no picks woven', lcost_gap: lc, lc: {loom: L.per, comp: cpart, pick: lp * L.pp}, lrun: true, synth: true, noair: noAir});
        u = lc;
        if (!(lp > 0)) L.nopick_ld++;
      } else {
        rs.forEach((r, i) => {
          const share = P > 0 ? r.picks / P : (i === 0 ? 1 : 0);   // no picks at all: the whole loom part on its first record
          const parts = {loom: L.per * share, comp: cpart * share, pick: (r.picks || 0) * L.pp}, lc = parts.loom + parts.comp + parts.pick;
          r.lrun = true; r.lc = parts; if (L.fix != null) r.fix = L.fix * share; if (noAir) r.noair = true;   // Round A3: its compressor part is unknown (fcFoldByQuality makes its quality a gap)
          if (!r.gap && r.costed && noAir) { r.lc_gap = FC_NOAIR; r.lc_noair = lc; }
          else if (!r.gap && r.costed) { r.lcost = lc; r.profit_lc = r.real - lc - (r.bleg ? r.bcharge : 0); }   // Round E2: no B grade on the cost side
          else { r.lcost_gap = lc; u += lc; }
        });
        if (!(P > 0) && u > 0) L.nopick_ld++;
        if (noAir && rs.some((r) => r.lc_noair != null)) L.noair_ld++;
      }
      if (u > 0) { L.unrec += u; L.unrec_ld++; }
    }
    // picks with no run minutes (D2): not counted in the looms running, so no per loom part or air; their picks carry the per pick parts
    const nu = new Set();
    for (const r of rows) {
      if (r.date !== d || ran.has(String(r.loom)) || r.synth) continue;
      const lc = (r.picks || 0) * L.pp;
      r.lc = {loom: 0, comp: 0, pick: lc}; if (L.fix != null) r.fix = 0;
      if (!r.gap && r.costed) { r.lcost = lc; r.profit_lc = r.real - lc - (r.bleg ? r.bcharge : 0); r.lc_norun = true; }
      else if (lc > 0) { r.lcost_gap = lc; L.unrec += lc; nu.add(String(r.loom)); }
    }
    L.unrec_ld += nu.size;
  }
  for (const r of rows) if (!r.gap && r.costed && r.profit_lc == null && !r.lc_gap) r.lc_gap = (lday[r.date] && lday[r.date].why) || 'no loom data for the day';
  return lday;
}
// ---- MB4 (Divyam, 25 Dec 2026; app audit changes 25 and 26): what a loom-day earns, and the price a quality needs.
// Earns = realisation − the costs that stop when the loom stops: its compressor share, the rest of POWER, cut pieces, warping, transport and packing, each as the loom cost
// method already shares it (fcLoomCost). So Earns = Profit (loom cost) + r.fix, the loom's share of what runs either way (instalment, staff, labour, maintenance and the other
// heads), and the two tie to the rupee. null where the row has no loom cost profit, or its day has no lines or no POWER line (never ₹0).
const fcEarns = (r) => r && !r.gap && r.profit_lc != null && r.fix != null ? r.profit_lc + r.fix : null;
// What a set of rows earns, every figure on one set of loom-days: those with a loom cost profit whose day's cost lines are in. → rupees: real − stop = earns, earns − fix = profit, over ld
// loom-days (*_ld = a loom a day); out = the priced loom-days left out, with why (the biggest reason's); null figures when none is left. A loom's cost with no price for its cloth is in none.
function fcEarnOf(rows) {
  const P = (rows || []).filter((r) => !r.gap), C = P.filter((r) => fcEarns(r) != null), sz = fcLds(P), n = (L) => sz(new Set(L.map((r) => r.date + '|' + r.loom))), ld = n(C), t = {ld, out: n(P) - ld, why: null, real: null, stop: null, earns: null, fix: null, profit: null, real_ld: null, stop_ld: null, earns_ld: null, fix_ld: null, profit_ld: null};
  if (t.out > 0) { const w = new Map(); for (const r of P) if (fcEarns(r) == null) { const k = r.lc_gap || (r.profit_lc == null ? 'no costing for the day' : 'the day\'s cost lines are not in'); w.set(k, (w.get(k) || 0) + r.picks); } t.why = [...w].sort((a, b) => b[1] - a[1])[0][0]; }
  if (!ld) return t;
  const sum = (f) => C.reduce((a, r) => a + f(r), 0);
  t.real = sum((r) => r.real); t.earns = sum(fcEarns); t.profit = sum((r) => r.profit_lc); t.stop = t.real - t.earns; t.fix = t.earns - t.profit;
  for (const k of ['real', 'stop', 'earns', 'fix', 'profit']) t[k + '_ld'] = t[k] / ld;
  return t;
}
// ---- MB11 (Divyam, 25 Dec 2026; app audit change 12): would speed alone pay for a quality? E: fcEarnOf of its rows, earned at the effective RPM now; its price and its cost a pick held, what it earns moves with its picks.
// → {need: the effective RPM at which what it earns covers its share of the costs that run either way (null: it earns nothing a pick, so no speed can), tg: its profit a loom-day at the speed tg, faster or slower than now}
function fcSpeedNeed(E, now, tg) {
  if (!E || !E.ld || !(now > 0)) return {need: null, tg: null}; const e = E.earns_ld, f = E.fix_ld;
  return {need: e > 0 ? now * f / e : null, tg: tg > 0 ? e * tg / now - f : null};
}
// The prices a quality needs over a set of its rows. The spec: break even = price now − profit a folded metre; never below = price now − what it earns a folded metre, both
// after vatav, and ÷ (1 − vatav) as billed. Here: the price at which Σ profit (Σ earns) of these rows would have been 0, the rest held: (Σ price part of sale value − Σ profit) ÷
// Σ (price part ÷ price). At one greige price the two are the same sum; an RFD price moves a greige metre by less than its vatav says (brokering, the RFD shortage), and a period
// with two prices has each day at its own. What its B grade gives up against A grade is held as it is.
// The rows of one record only: the one in force on the last priced day (a quality moved to another fabric, or from greige to RFD, has another price: those loom-days are counted in
// other). now = its price on that day. r.price in rupees on the screens; the brief's pack holds no rate, only r.px (the price against the last one, left out when the same), so there the
// answers are in shares of the price now. → {now, even, never, vat, ld, days, other, changed, fabric, date, why, and for the Working: units (₹ of sale value each ₹1 on the price brings), avg (the price
// the period was valued at), prof and earns (₹)}
function fcPriceNeed(rows) {
  const R = (rows || []).filter((r) => !r.gap && r.fabric != null && r.pv0 > 0), pr = (r) => r.price ?? r.px ?? 1;
  if (!R.length) return {now: null, even: null, never: null, why: 'not priced'};
  const date = R.reduce((a, r) => r.date > a ? r.date : a, ''), onDay = new Map();
  for (const r of R) if (r.date === date) onDay.set(r.fabric, (onDay.get(r.fabric) || 0) + r.picks);
  const fabric = [...onDay].sort((a, b) => b[1] - a[1])[0][0], Q = R.filter((r) => r.fabric === fabric), last = Q.find((r) => r.date === date), ld = (L) => fcLds(L)(new Set(L.map((r) => r.date + '|' + r.loom)));
  const o = {now: pr(last), vat: last.vat ?? null, even: null, never: null, ld: 0, days: 0, other: ld(R.filter((r) => r.fabric !== fabric)), changed: new Set(Q.map((r) => pr(r).toPrecision(9))).size > 1, fabric, date, why: null};
  const C = Q.filter((r) => fcEarns(r) != null && r.s != null);
  if (!C.length) return Object.assign(o, {why: 'no loom cost profit'});
  let part = 0, units = 0, prof = 0, earns = 0;
  for (const r of C) { const v = r.pv0 * (1 - r.s); part += v; units += v / pr(r); prof += r.profit_lc; earns += fcEarns(r); }
  return Object.assign(o, {even: (part - prof) / units, never: (part - earns) / units, ld: ld(C), days: new Set(C.map((r) => r.date)).size, units, avg: part / units, prof, earns});
}
// Each day's rupees of a set of rows, for the month at its pace (monthPace, calc.js): {date: {sale, real, profit}}; null = no figure that day. A day with nothing priced puts its loom
// cost not recovered in the profit, as the month to date does (unrec_only)
function fcDayRs(rows) {
  const o = {};
  for (const g of fcGroup(rows, (r) => r.date, true)) o[g.key] = {sale: g.priced_ld ? g.sale : null, real: g.priced_ld ? g.real : null, profit: g.lc_ld ? g.profit_lc : g.unrec_only ? -g.unrec : null};
  return o;
}
// ---- MB8 (Divyam, 25 Dec 2026; app audit change 10; money, Admin and Owner only): what one day's Profit (loom cost) is made of, and what moved it from the day before.
// rows: fcAnalyse rows of one day. real = the realisation of the loom-days with a loom cost, cost = their loom cost + the loom cost not recovered, so real − cost = profit to the rupee, the Profit tile's
// own figure. quals = each quality's profit, none = the looms that ran with no price (their cost, no realisation beside it): Σ quals + none = profit. left = the priced looms with no loom cost, in neither
// side, with why. A day with no loom cost profit: null figures, never ₹0, and off = the loom cost not recovered on it (Risk C, 24 Nov 2026), which any adding up of days still takes off. rec = the day's loom cost not recovered, {none (looms with no price), idle (looms that wove nothing)}. idle = the looms that ran and wove nothing, named apart from those with no price (Risk D, 24 Nov 2026): Σ quals + none + idle = profit.
const fcIdle = (r) => r.gap === 'no picks' || r.gap === 'no picks woven', fcNoPrice = (r) => !!r.gap && !fcIdle(r) && (r.picks > 0 || r.lcost_gap > 0);
// The loom cost these rows ran up with no price beside it (lcost_gap), in rupees; none known: null, never ₹0. The cost beside "Give … a head group" on Today too
function fcOffCost(rows) { const C = (rows || []).filter((r) => r.lcost_gap > 0); return C.length ? C.reduce((a, r) => a + r.lcost_gap, 0) : null; }
function fcDayMoney(rows) {
  const R = rows || [], t = fcSum(R), C = R.filter((r) => !r.gap && r.profit_lc != null), N = R.filter(fcNoPrice), I = R.filter((r) => fcIdle(r) && r.lcost_gap > 0), P = R.filter((r) => !r.gap && r.profit_lc == null), sum = (L, f) => L.reduce((a, r) => a + f(r), 0), n = (L) => new Set(L.map((r) => +r.loom)).size;
  const o = {real: null, cost: null, profit: null, off: t.unrec_only ? t.unrec : null, rec: {none: fcOffCost(N) || 0, idle: fcOffCost(I) || 0}, quals: [], none: null, idle: null, left: P.length ? {looms: n(P), why: (P.find((r) => r.lc_gap) || {}).lc_gap || null} : null, priced: n(R.filter((r) => !r.gap))};
  if (t.profit_lc == null) return o;
  const by = new Map(); for (const r of C) { const k = String(r.width) + '|' + r.hg; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  o.quals = [...by.values()].map((L) => ({w: String(L[0].width), hg: L[0].hg, looms: n(L), profit: sum(L, (r) => r.profit_lc)})).sort((a, b) => Math.abs(b.profit) - Math.abs(a.profit) || a.hg.localeCompare(b.hg));
  const off = (L) => L.length ? {looms: n(L), profit: 0 - (fcOffCost(L) || 0)} : null; o.none = off(N); o.idle = off(I);
  return Object.assign(o, {real: sum(C, (r) => r.real), profit: t.profit_lc, cost: sum(C, (r) => r.real) - t.profit_lc});
}
// What each did to the profit, the day less the day before: real + cost = profit (cost: a dearer day takes off, so it is below 0). null when either day has no loom cost profit
function fcDayMove(a, b) {
  if (!a || !b || a.profit == null || b.profit == null) return null;
  return {real: a.real - b.real, cost: b.cost - a.cost, profit: a.profit - b.profit};
}
// The average profit a day over days ([fcDayMoney]), so that n × it is the profit of the days together, as the month to date's: a day with a profit counts with it, a day with none but a loom cost not
// recovered (off) with that cost taken off (Risk C); any other day counts neither in the sum nor in what it is divided by. n = the days counted, off = how many of them had no profit of their own; none, idle = the loom cost not recovered inside it, ₹ a day, of looms with no price and of looms that wove nothing (Risk D). No day
// with a profit: null, never ₹0
function fcDaysProfit(M) {
  const V = (M || []).filter((x) => x && (x.profit != null || x.off != null)), off = V.filter((x) => x.profit == null).length, avg = (f) => V.reduce((a, x) => a + f(x), 0) / V.length; if (V.length === off) return {v: null, n: 0, off: 0, none: 0, idle: 0};
  return {v: avg((x) => x.profit != null ? x.profit : -x.off), n: V.length, off, none: avg((x) => x.rec ? x.rec.none : 0), idle: avg((x) => x.rec ? x.rec.idle : 0)};
}
// Rupees as they are shown: whole, and adding up to their total as shown (what rounding leaves over goes on the largest)
function fcWhole(V, tot) { const R = V.map(Math.round), i = R.reduce((b, v, k) => Math.abs(v) > Math.abs(R[b]) ? k : b, 0); if (R.length) R[i] += Math.round(tot) - R.reduce((a, v) => a + v, 0); return R; }
// ---- Round A3, item 8 (Divyam, 24 Nov 2026): the folded cost per pick of each quality (head group × width), on the loom
// cost method. Each quality carries its own loom cost (the compressor by its air, the rest of POWER (on the chosen basis) + cut piece
// loss per pick, other heads per loom running; fcLoomCost's parts r.lc). Round E2 (29 Nov 2026): no B grade in it any more
// (it was its own B grade net of B grade revenue); B grade is valued in sale value at this figure (fcBFold). Its A-grade folded picks = its picks × (1 − its quality's own folding % (Round A10; was one s, the same for
// every quality) − its B grade picks (its register metres × the quality's PICK; what cannot be pinned to a loom of the day,
// spread over the day's picks) − its share of the day's cut piece picks (by picks). So the qualities' A-grade folded picks
// add up to the floor's picks × (1 − s) − B − C. Folded cost per pick = cost ÷ A-grade folded picks × 100 (paise).
// rows: fcAnalyse rows (all widths) of the days wanted (they need rows.lday); reg: [{date, loom, m, ppi}]; fold: {date: {C, w}}
// (the day's cut piece picks and the floor's PICK, foldDay); s: a number or (Round A10) each quality's own folding % (fcShortQ). A day without a loom cost
// (no costing, no loom data) or without its folding figures is left out (out). Round A4 (Divyam, 24 Nov 2026, answer 1 a): a
// loom-day that ran with no CFM reading, on a day with a compressor, is left out of its quality (its cost, picks, B grade and
// cut piece share) and counted in noair (loom-days, named on screen); a quality with nothing left is a gap, never ₹0.
// Round A4, the reference (the Quality grid): scale(r) = how many times its picks the loom-day would weave at the reference
// effective RPM (null = no reference for it). Its picks, B grade picks and rupees and cut piece share scale; the loom cost
// stays (Round Y decision 4). A loom-day with no reference is left out and counted in noref.
// Round A6 (Divyam, 25 Nov 2026, answer 1 b): key(r) → [group key, name, width] groups the rows another way; fcFqAll groups a
// quality across both widths by its head group's Style-map root (hg0), whatever its fabric names on each width. With a key
// there are no width rows (widths []); each group carries names (its head groups' shown names) and ws (its widths).
// → {s, groups: [{key, hg, width, names, ws, ld, picks, cost, B, C, A, pp, noair, noref}], widths, all, days, out}
const fcFqWidth = (r) => [r.hg + '|' + r.width, r.hg, r.width];
const fcFqAll = (r) => ['r:' + (r.hg0 || r.hg), r.hg0 || r.hg, 'all'];
function fcFoldByQuality(rows, reg, fold, s, from, to, scale, key) {
  if (!fcSOk(s)) return null;   // Round A10: s a number or a map (each quality its own folding %)
  const lday = rows.lday || {}, P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0);
  const okDay = (d) => lday[d] && lday[d].per != null && fold && fold[d] && typeof fold[d].C === 'number' && isFinite(fold[d].C);
  // the days: every date of the rows, and every costed day the loom cost table holds in from..to (a costed day with no fabric record is named, not dropped)
  const inR = (d) => (!from || d >= from) && (!to || d <= to);
  const days = [...new Set([...rows.map((r) => r.date), ...Object.keys(lday)].filter(inR))].sort(), use = new Set(days.filter(okDay));
  const out = days.filter((d) => !use.has(d)).map((d) => ({date: d, why: !lday[d] ? 'no costing day' : lday[d].per == null ? lday[d].why || 'no loom cost' : 'no folding figures'}));
  // B grade picks ride on the fabric records' picks only, as the engine charges B grade rupees (a loom with no fabric record
  // carries none of either). Round A7: worked by fcAfoldParts, the helper the Realisation tab's A-grade folded picks use too.
  const R = rows.filter((r) => use.has(r.date) && r.lc), parts = fcAfoldParts(R, reg, fold);
  const G = new Map(), add = (k, hg, width) => { if (!G.has(k)) G.set(k, {key: k, hg, width, names: new Set(), ws: new Set(), ld: new Set(), picks: 0, pf: 0, cost: 0, B: 0, C: 0, noair: new Set(), noref: new Set()}); return G.get(k); };
  for (const r of R) {
    const g = add(...(key || fcFqWidth)(r)), p = P(r), q = parts.get(r), k = r.date + '|' + r.loom;
    g.names.add(r.hg); g.ws.add(String(r.width));
    if (r.noair) { g.noair.add(k); continue; }   // answer 1 a: left out and named, the rest of the quality stands
    const f = scale ? scale(r) : 1;
    if (!(typeof f === 'number' && isFinite(f) && f >= 0)) { g.noref.add(k); continue; }
    g.ld.add(k); g.picks += p * f; g.pf += p * f * (1 - fcSOf(s, r));   // Round A10: its picks after its own quality's folding %
    g.cost += r.lc.loom + r.lc.comp + r.lc.pick;   // Round E2: the loom cost only (B grade is valued in sale value, not costed)
    g.B += f * q.B;
    g.C += f * q.C;
  }
  // the loom-days are counted once each (a changeover loom-day sits in two qualities): the width and Both widths rows take the union of the keys (Fable review, Round A4)
  const fin = (g) => { g.keys = {ld: g.ld, noair: g.noair, noref: g.noref}; for (const x of ['ld', 'noair', 'noref']) g[x] = g.keys[x].size;
    g.A = (typeof s === 'number' ? g.picks * (1 - s) : g.pf) - g.B - g.C; g.pp = g.ld > 0 && g.A > 0 ? 100 * g.cost / g.A : null;
    g.sq = typeof s === 'number' ? s : g.picks > 0 ? 1 - g.pf / g.picks : null; return g; };   // Round A10: the folding % its picks were taken at (a width row: the mix)
  const groups = [...G.values()].map(fin).sort((a, b) => b.picks - a.picks);
  const tot = (L, x) => L.reduce((a, g) => a + g[x], 0), un = (L, x) => new Set(L.flatMap((g) => [...g.keys[x]]));
  const sum = (L, key) => fin({key, ld: un(L, 'ld'), picks: tot(L, 'picks'), pf: tot(L, 'pf'), cost: tot(L, 'cost'), B: tot(L, 'B'), C: tot(L, 'C'), noair: un(L, 'noair'), noref: un(L, 'noref')});
  const strip = (g) => { delete g.keys; if (g.names) { g.names = [...g.names].sort(); g.ws = [...g.ws].sort(); } return g; };
  const widths = key ? [] : [...new Set(groups.map((g) => g.width))].sort().map((w) => Object.assign(sum(groups.filter((g) => g.width === w), w + ' cm'), {width: w}));
  const all = sum(groups, 'Both widths');
  [...groups, ...widths, all].forEach(strip);
  return {s, groups, widths, all, days: [...use], out};
}
// ---- WD chain LD (Divyam, 24 Dec 2026, 12:03; spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md section 8a): each loom's own loom cost per folded pick. The same
// loom cost (r.lc), folded picks (its quality's folding %, B grade and cut pieces off, fcAfoldParts) and days as fcFoldByQuality, kept loom-day by loom-day, so a quality's looms add
// up to its figure in rupees and in picks. A loom not priced has a loom cost too. scale(r): as fcFoldByQuality's, the picks at the reference effective RPM ÷ now, loom cost held.
// (The spec's name for it, fcLoomCost, is the loom cost method's own function above.)
// → {by: Map 'date|loom|head group|width' → {date, loom, hg, width, run (other heads, its share), comp (compressor air), pick (the same on every pick), cost, picks, A (A-grade folded
// picks), Ar (at the reference | null), why ('no CFM reading' | 'no folding %' | null)}, days (dates with a figure), out: [{date, why}]}
function fcLoomFold(rows, reg, fold, s, from, to, scale) {
  if (!fcSOk(s)) return null;
  const lday = rows.lday || {}, P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0), inR = (d) => (!from || d >= from) && (!to || d <= to);
  const why = (d) => !lday[d] ? 'no costing day' : lday[d].per == null ? lday[d].why || 'no loom cost' : !(fold && fold[d] && typeof fold[d].C === 'number' && isFinite(fold[d].C)) ? 'no folding figures' : null;
  const days = [...new Set([...rows.map((r) => r.date), ...Object.keys(lday)].filter(inR))].sort(), use = new Set(days.filter((d) => !why(d)));
  const R = rows.filter((r) => use.has(r.date) && r.lc), parts = fcAfoldParts(R, reg, fold), by = new Map();
  for (const r of R) {
    const k = [r.date, r.loom, r.hg, r.width].join('|'), q = parts.get(r), p = P(r), sr = fcSOf(s, r), f = scale ? scale(r) : null;
    const o = by.get(k) || {date: r.date, loom: +r.loom, hg: r.hg, width: String(r.width), run: 0, comp: 0, pick: 0, cost: 0, picks: 0, A: 0, Ar: 0, why: null}; by.set(k, o);
    if (r.noair) o.why = 'no CFM reading'; else if (sr == null) o.why = o.why || 'no folding %';
    const A = sr == null ? 0 : p * (1 - sr) - q.B - q.C;
    o.run += r.lc.loom; o.comp += r.lc.comp; o.pick += r.lc.pick; o.cost += r.lc.loom + r.lc.comp + r.lc.pick; o.picks += p; o.A += A;
    o.Ar = o.Ar == null || !(typeof f === 'number' && isFinite(f) && f >= 0) ? null : o.Ar + A * f;
  }
  return {by, days: [...use], out: days.filter((d) => !use.has(d)).map((d) => ({date: d, why: why(d)}))};
}
// Loom-days of fcLoomFold added up (never an average of days): [{o, f}], f = the share of the day that counts (a day cut to one shift: that shift's share of its picks; else 1). A loom-day
// with no figure is left out and told. → {n (loom-days), cost, A, pp (paise per folded pick), run, comp, pick (its three parts, paise, which add up to pp), ref (at the reference | null),
// left: [{date, why}]}; pp null with no folded pick
function fcLoomCpp(L) {
  const t = {n: 0, cost: 0, A: 0, run: 0, comp: 0, pick: 0, Ar: 0, left: []};
  for (const {o, f = 1} of L || []) {
    if (o.why) { t.left.push({date: o.date, why: o.why}); continue; }
    t.n++; for (const k of ['cost', 'A', 'run', 'comp', 'pick']) t[k] += o[k] * f;
    t.Ar = t.Ar == null || o.Ar == null ? null : t.Ar + o.Ar * f;
  }
  const pp = (v, a = t.A) => t.n && a > 0 ? 100 * v / a : null;
  return {n: t.n, cost: t.cost, A: t.A, pp: pp(t.cost), run: pp(t.run), comp: pp(t.comp), pick: pp(t.pick), ref: t.Ar == null ? null : pp(t.cost, t.Ar), left: t.left};
}
// ---- BM chain BM4 (Divyam, 22 Dec 2026, period options): the days a money card over a period uses, and those it leaves out whole, each with its
// reason, so realisation, folded cost and profit stand on the same days and no day counts as 0: a day needs its costing, its loom cost, its
// folding figures and something priced. dates: the period's days; rows: fcAnalyse rows; lday: rows.lday; fold: {date: {C, w}}. → {days, out: [{date, why}]}
function fcPerDays(dates, rows, lday, fold) {
  const priced = new Set((rows || []).filter((r) => !r.gap).map((r) => r.date)), L = lday || {}, days = [], out = [];
  for (const d of [...new Set(dates || [])].sort()) {
    const why = !L[d] ? 'no costing day' : L[d].per == null ? L[d].why || 'no loom cost' : !(fold && fold[d] && typeof fold[d].C === 'number' && isFinite(fold[d].C)) ? 'no folding figures' : !priced.has(d) ? 'nothing priced' : null;
    if (why) out.push({date: d, why}); else days.push(d);
  }
  return {days, out};
}
// The check line of the target folded cost over a period (fcTargetFoldByQuality's tie, one entry a day): the days' figures added
function fcTieSum(tie) {
  const o = {n: 0, cost: 0, lo: 0, sum: 0, want: 0, diff: 0};
  for (const t of tie || []) { o.n++; for (const k of ['cost', 'lo', 'sum', 'want', 'diff']) o[k] += t[k]; }
  return o;
}
// One loom row's realisation over a period at its effective RPM as run and at each reference: its priced loom-days' rupees added (items: [{gap} or
// {now, bm, best, tg}]). A loom-day not priced is in neither side (gaps); a reference one of them lacks is null. → {now, bm, best, tg, n, gaps}
function fcRefSums(items) {
  const n = (v) => typeof v === 'number' && isFinite(v), P = (items || []).filter((x) => !x.gap && n(x.now)), o = {n: P.length, gaps: (items || []).length - P.length};
  for (const k of ['now', 'bm', 'best', 'tg']) o[k] = P.length && P.every((x) => n(x[k])) ? P.reduce((a, x) => a + x[k], 0) : null;
  return o;
}
// ---- Round A8 (Divyam, 25 Nov 2026, the Quality period bar, answers 2 a and 3 b): a quality's folded cost per pick over a
// period = Σ the days' cost ÷ Σ their A-grade folded picks × 100, each day worked by fcFoldByQuality at its own month-to-date
// folding shortage, and the reference the same way (each day re-worked at the reference effective RPM). days: [{date, why}
// (a day with no figure: no shortage, no costing, no loom cost or no folding figures; left out and named) or {date, F, R}
// (fcFoldByQuality now and at the reference, R null when there is no reference)]; k: the group's key. A day the quality did
// not weave is skipped. The reference stands only when every day used has one (a head group with no reference effective
// RPM has none on any day). → {cost, A, pp, ld, noair, days (dates used), out, ref: {cost, A, pp} | null}, or null when the
// quality wove on no day with a figure (its cost is never shown as 0).
function fcFoldPool(days, k) {
  let cost = 0, A = 0, ld = 0, noair = 0, rc = 0, rA = 0, refOk = true;
  const used = [], out = [];
  for (const d of days || []) {
    if (d.why) { out.push({date: d.date, why: d.why}); continue; }
    const g = d.F && d.F.groups.find((x) => x.key === k);
    if (!g) continue;
    noair += g.noair || 0;
    if (!(g.ld > 0)) continue;
    cost += g.cost; A += g.A; ld += g.ld; used.push(d.date);
    const r = d.R && d.R.groups.find((x) => x.key === k);
    if (!r || !(r.ld > 0) || r.noref) refOk = false; else { rc += r.cost; rA += r.A; }
  }
  if (!used.length) return noair || out.length ? {cost: null, A: null, pp: null, ld: 0, noair, days: used, out, ref: null} : null;
  return {cost, A, pp: A > 0 ? 100 * cost / A : null, ld, noair, days: used, out, ref: refOk ? {cost: rc, A: rA, pp: rA > 0 ? 100 * rc / rA : null} : null};
}
// ---- Round A6 (Divyam, 25 Nov 2026, answers 2 a and 3 a): the target folded cost per pick of each quality, the day and month
// to date: Target profit per pick's target folded cost (fcTargetFoldLc) split quality by quality. Each loom-day row keeps its
// loom cost (fcLoomCost's parts r.lc; Round Y decision 4) less its share of the cut piece loss (its picks × the cut piece loss
// ÷ the day's picks, as the per pick part charges it), less its own CFM saving (Target cost per pick step 1), less its share
// of the pressure saving (step 2, by its air after step 1), plus its own added costs (step 4); no B grade and no cut pieces
// (step 5). Its target A-grade folded picks = (its picks + its extra picks at the target effective RPM) × (1 − s, the same
// quality figures as the folded cost; Round A10). A quality = Σ its loom-days' target cost ÷ Σ their target A-grade folded
// picks × 100 (paise); the width rows, Both widths and month to date add up the same way (Σ cost ÷ Σ picks, never an average).
// A loom-day whose Target cost per pick record has a gap (no CFM reading, no target CFM, no target RPM, no picks per metre)
// is left out of its quality and named (lo, with its reasons), never counted as 0; a quality with nothing left is a gap.
// The tie (each day): the qualities' target cost + that of the loom-days left out = the day's target cost on Target profit
// per pick (L.total − L.cut − Sc − Sp + Add), to the rupee. A row that wove picks with no run minutes has no record: no
// saving, no extra picks (it did not run), not a gap.
// days: [{date, rows (fcAnalyse rows of that day, with r.lc), L (rows.lday[date]), parts (targetCost's parts: loom, hg,
// cfmRs, E, a1, addRs, gaps), Sc, Sp, Add (the day's savings and added costs, ₹, or null)}]; s: the folding shortage; key as
// fcFoldByQuality. → {s, groups: [{key, hg, width, names, ws, ld, lo, why, picks, E, lc, cut, cfm, press, add, cost, A, pp}],
// widths, all, tie: [{date, cost, lo, sum, want, diff, nrec, gaps}], out: [{date, why}] (days left out)}
function fcTargetFoldByQuality(days, s, key) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  if (!fcSOk(s)) return null;   // Round A10: s a number or a map (each quality its own folding %)
  const P = (r) => r.synth ? (r.lpicks || 0) : (r.picks || 0), G = new Map(), tie = [], out = [];
  const add = (k, hg, width) => { if (!G.has(k)) G.set(k, {key: k, hg, width, names: new Set(), ws: new Set(), ld: new Set(), lo: new Set(), why: {}, picks: 0, E: 0, pfE: 0, lc: 0, cut: 0, cfm: 0, press: 0, add: 0}); return G.get(k); };
  for (const D of days || []) {
    const L = D.L, rows = (D.rows || []).filter((r) => r.date === D.date && r.lc);
    if (!L || L.per == null) { out.push({date: D.date, why: (L && L.why) || 'no loom cost for the day'}); continue; }
    if (!rows.length) { out.push({date: D.date, why: 'no fabric data for the day'}); continue; }
    if (!(L.ptot > 0)) { out.push({date: D.date, why: 'no picks woven'}); continue; }   // numbers review: nothing to share the day's cost over
    const rec = new Map();   // the Target cost per pick records of a loom × head group, added up
    for (const q of D.parts || []) {
      const k = q.loom + '|' + q.hg, o = rec.get(k) || {cfm: 0, add: 0, E: 0, a1: 0, gaps: []};
      if (n(q.cfmRs)) o.cfm += q.cfmRs;
      if (n(q.addRs)) o.add += q.addRs;
      if (n(q.E)) o.E += q.E;
      if (n(q.a1)) o.a1 += q.a1;
      for (const x of q.gaps || []) if (!o.gaps.includes(x)) o.gaps.push(x);
      rec.set(k, o);
    }
    const A1 = [...rec.values()].reduce((a, o) => a + o.a1, 0), Sp = n(D.Sp) ? D.Sp : 0;
    const lp = new Map(), cnt = new Map();   // the picks and rows of a loom × head group (a share when one record covers several rows)
    for (const r of rows) { const k = r.loom + '|' + r.hg; lp.set(k, (lp.get(k) || 0) + P(r)); cnt.set(k, (cnt.get(k) || 0) + 1); }
    let tot = 0, lo = 0;
    const used = new Set();
    for (const r of rows) {
      const k = r.loom + '|' + r.hg, o = rec.get(k), p = P(r), lpk = lp.get(k) || 0, f = lpk > 0 ? p / lpk : 1 / cnt.get(k);
      // numbers review: a day whose B grade could not ride on a fabric record carries it per loom (L.bper inside L.per); the
      // target has no B grade, so that share comes off the loom cost
      const bp = L.bper && L.per > 0 && L.n > 0 ? r.lc.loom * (L.bper / L.n) / L.per : 0, lc = r.lc.loom + r.lc.comp + r.lc.pick - bp;
      const cut = n(L.cut) && L.cut ? p * L.cut / L.ptot : 0;
      if (o) used.add(k);
      const cfm = o ? o.cfm * f : 0, press = o && A1 > 0 ? Sp * o.a1 / A1 * f : 0, ad = o ? o.add * f : 0, E = o ? o.E * f : 0;
      const tc = lc - cut - cfm - press + ad, g = add(...(key || fcFqWidth)(r)), ldk = r.date + '|' + r.loom;
      g.names.add(r.hg); g.ws.add(String(r.width)); tot += tc;
      const gaps = o ? o.gaps : r.lrun ? ['not on Target cost per pick made that day'] : [];
      if (gaps.length) { g.lo.add(ldk); for (const x of gaps) (g.why[x] = g.why[x] || new Set()).add(ldk); lo += tc; continue; }
      g.ld.add(ldk); g.picks += p; g.E += E; g.pfE += (p + E) * (1 - fcSOf(s, r)); g.lc += lc; g.cut += cut; g.cfm += cfm; g.press += press; g.add += ad;
    }
    // numbers review: a record with no row of its own (its loom|hg not in the fabric rows) and a pressure saving with no air
    // to share it by belong to no quality: they go with what is left out, so the day still ties
    let nrec = 0;
    for (const [k, o] of rec) if (!used.has(k)) { const x = -o.cfm - (A1 > 0 ? Sp * o.a1 / A1 : 0) + o.add; lo += x; tot += x; nrec++; }
    if (!(A1 > 0) && Sp) { lo -= Sp; tot -= Sp; }
    const want = L.total - (n(L.cut) ? L.cut : 0) - (n(D.Sc) ? D.Sc : 0) - Sp + (n(D.Add) ? D.Add : 0);
    tie.push({date: D.date, cost: tot - lo, lo, sum: tot, want, diff: tot - want, nrec, gaps: D.gaps || []});
  }
  const fin = (g) => { g.cost = g.lc - g.cut - g.cfm - g.press + g.add; g.A = typeof s === 'number' ? (g.picks + g.E) * (1 - s) : g.pfE; g.sq = typeof s === 'number' ? s : g.picks + g.E > 0 ? 1 - g.pfE / (g.picks + g.E) : null; g.pp = g.ld.size > 0 && g.A > 0 ? 100 * g.cost / g.A : null; return g; };
  const groups = [...G.values()].map(fin).sort((a, b) => b.picks - a.picks);
  const F = ['picks', 'E', 'pfE', 'lc', 'cut', 'cfm', 'press', 'add'];
  const sum = (L, k) => { const o = {key: k, ld: new Set(L.flatMap((g) => [...g.ld])), lo: new Set(L.flatMap((g) => [...g.lo])), why: {}};
    for (const x of F) o[x] = L.reduce((a, g) => a + g[x], 0);
    for (const g of L) for (const [w, c] of Object.entries(g.why)) for (const x of c) (o.why[w] = o.why[w] || new Set()).add(x);
    return fin(o); };
  const widths = key ? [] : [...new Set(groups.map((g) => g.width))].sort().map((w) => Object.assign(sum(groups.filter((g) => g.width === w), w + ' cm'), {width: w}));
  const all = sum(groups, 'Both widths');
  for (const g of [...groups, ...widths, all]) { g.ld = g.ld.size; g.lo = g.lo.size; for (const w in g.why) g.why[w] = g.why[w].size; if (g.names) { g.names = [...g.names].sort(); g.ws = [...g.ws].sort(); } }
  return {s, groups, widths, all, tie, out};
}
// Round A5 (Divyam, 25 Nov 2026, option B): the split bar of Realisation per pick by quality on Actions. Round A7 (the
// folded basis): real = the quality's realisation per A-grade folded pick and fold = the folded cost per pick of the same
// priced loom-days with a loom cost profit (fcSum's real_fp_lc and cost_fp), so the difference IS the profit per folded pick.
// cover = the part of the bar the cost takes (grey), over = what is left above it (green), short = how far the cost runs past
// the realisation (red). Either missing = null (a gap, never 0). → {diff, cover, over, short} in paise.
function fcRealLessFold(real, fold) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  if (!n(real) || !n(fold)) return null;
  const diff = real - fold;
  return {diff, cover: Math.max(0, Math.min(real, fold)), over: Math.max(0, diff), short: Math.max(0, -diff)};
}
// Round QP (Divyam, 29 Dec 2026): one quality's (or one loom's) two per pick figures as its bar of Realisation per pick by
// quality has them, so a quality's own page and that card never differ. rows: its loom-days as fcAnalyse gives them. real =
// its realisation per A-grade folded pick over the priced loom-days with a loom cost profit (fcSum's real_fp_lc; when none
// has one, over every priced loom-day with A-grade folded picks: real_fp, and lc is false); cost = the folded cost per pick
// of those same loom-days (cost_fp: their loom cost ÷ their A-grade folded picks; no loom cost not recovered in it, as on
// the bar); profit = real − cost (fcRealLessFold). Any of them not known = null (a gap, never 0). ld: the loom-days the cost
// is on; pld: the priced loom-days with A-grade folded picks; nofold: the priced loom-days with none yet; priced: priced picks;
// A: the A-grade folded picks real is over.
function fcPerPick(rows) {
  const n = (v) => typeof v === 'number' && isFinite(v), t = fcSum(rows || [], false);
  const lc = n(t.real_fp_lc), real = lc ? t.real_fp_lc : n(t.real_fp) ? t.real_fp : null, cost = n(t.cost_fp) ? t.cost_fp : null, d = fcRealLessFold(real, cost);
  return {real, cost, profit: d ? d.diff : null, lc, ld: t.fl_ld, pld: t.fp_ld, nofold: t.nofold_ld, priced: t.priced, A: lc ? t.afold_lc : t.afold};
}
// Round B3 (Divyam, 27 Nov 2026): the realisation share pie of Realisation per pick by quality (Current, Best or Target).
// items: [{key, real, ...}] with real = the quality's realisation ₹. A slice only for real > 0: its share = real ÷ the total
// of the slices (so the pie adds to 100%). real ≤ 0 is listed apart (neg), never a slice; real not a number is a gap (gap),
// never 0. Slices under `min` (0.03) of the total go into one Others slice (its own items kept in `items`), unless only one
// would go there (then it stays as itself); past the maxN (9) largest, the rest always go into Others (no colour repeats). Largest first. → {total, slices: [{key, real, pct, items?}], neg, gap}.
function fcShare(items, min = 0.03, maxN = 9) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  const pos = items.filter((x) => n(x.real) && x.real > 0).sort((a, b) => b.real - a.real);
  const neg = items.filter((x) => n(x.real) && x.real <= 0), gap = items.filter((x) => !n(x.real));
  const total = pos.reduce((a, x) => a + x.real, 0);
  if (!(total > 0)) return {total: null, slices: [], neg, gap};
  let big = pos.filter((x) => x.real / total >= min), small = pos.filter((x) => x.real / total < min);
  const cap = big.length > maxN;
  if (cap) { small = big.slice(maxN).concat(small); big = big.slice(0, maxN); }
  const grp = small.length > 1 || cap, slices = (grp ? big : pos).map((x) => Object.assign({}, x, {pct: x.real / total}));
  if (grp) { const r = small.reduce((a, x) => a + x.real, 0); slices.push({key: 'Others', others: true, real: r, pct: r / total, items: small.map((x) => Object.assign({}, x, {pct: x.real / total}))}); }
  return {total, slices, neg, gap};
}
// What the analysis charged against what the plant's costing says the same days cost (review 7): the folded cost is per
// A-grade folded pick and is applied to every woven pick, so the two differ when folding runs behind or ahead of weaving.
// Round Y: charged_lc, the loom cost basis (each day's pool ÷ looms running, per loom-day, priced or not, plus B grade),
// ties to the plant's figure on every day with loom data (lc_days); lc_nodays counts costed days without it.
function fcReconcile(rows, costing) {
  const days = new Set(rows.map((r) => r.date)), legacy = rows.some((r) => r.bleg);
  let plant = 0, bnet = 0, nodays = 0, noreg = 0, charged_lc = 0, plant_lc = 0, lc_days = 0, lc_nodays = 0;
  const lday = rows.lday || null;
  for (const c of costing || []) {
    if (!days.has(c.date)) continue;
    const k = fcCostDay(c); if (!k) continue;
    plant += k.fold * c.afold * 1e5; bnet += k.bnet; nodays++;
    // the plant's folded total as it is (Round A5, 25 Nov 2026); Round E2: less its net B grade, so the loom cost check is loom
    // cost = the basis's OPEX + cut piece loss (a legacy run, before E2, still adds the B grade it charges)
    if (lday) { const L = lday[c.date]; if (L && L.per != null) { lc_days++; plant_lc += legacy ? k.fold * c.afold * 1e5 : k.base * c.afold * 1e5; } else lc_nodays++; }
  }
  for (const r of rows) {
    if (lday && lday[r.date] && lday[r.date].per != null) charged_lc += (r.lcost ?? r.lcost_gap ?? r.lc_noair ?? 0) + (r.bleg ? (r.bcharge ?? r.bcharge_gap ?? 0) : 0);   // Round A3: a loom with no CFM reading is charged too (its profit is the gap); Round E2: no B grade
  }
  for (const [, b] of rows.bday || []) if (!b.reg) noreg++;
  return {plant, days: nodays, bnet, noreg, uncosted: [...days].filter((d) => !(costing || []).some((c) => c.date === d && fcCostDay(c))).length,
          charged_lc: lday ? charged_lc : null, plant_lc: lday ? plant_lc : null, diff_lc: lday ? charged_lc - plant_lc : null, lc_days, lc_nodays};
}
// Totals of a set of rows: picks (all and priced), coverage, rupees and paise per pick, loom-days.
// Round Y: the loom cost basis too. withU (default true): the rows are the whole floor or one width, so the loom cost of
// their running loom-days that are not priced (unrec) is taken off profit_lc, and ₹ a loom a day divides by every running
// loom-day with a loom cost (D3). withU false (By loom, By head group): priced rows only, never U.
// WD3 (Divyam, 24 Dec 2026; spec claude/2026-12-24_weft-drilldowns-and-loom-dashboard-plan.md 6a, docs branch): a loom-day of the period since its beam changeover that counts one
// shift only: every rupee, metre and pick of the row × f, that shift's share of the loom-day's picks. part = it is half a loom-day in fcSum's averages; cmin = the shift's own
// run + stopped minutes (fxRefRows)
function fcShareRow(r, f, cmin) {
  const sc = (v) => typeof v === 'number' && isFinite(v) ? v * f : v, o = fcScaleRow(r, f);
  for (const k of ['lcost', 'lcost_gap', 'lpicks', 'profit_lc', 'fix']) if (k in r) o[k] = sc(r[k]);
  return Object.assign(o, {part: 0.5, cmin});
}
// How many loom-days a set of 'date|loom' keys is: a loom-day cut to one shift (part) is a half
const fcLds = (rows) => { const h = new Map(); for (const r of rows || []) if (r.part) h.set(r.date + '|' + r.loom, r.part); return !h.size ? (S) => S.size : (S) => { let n = S.size; for (const [k, v] of h) if (S.has(k)) n -= 1 - v; return n; }; };
const FC_NOAIR = 'no CFM reading for the loom';
const FC_PFNAME = 'plant figure whose costing name has no head group';   // MB2
function fcSum(rows, withU = true) {
  // Round E2: bgive = the sale value the priced rows' B grade gives up against A grade (sale and real are after it); bm = their
  // B grade metres valued; bnov_ld = priced loom-days whose B grade is not valued (no costing day yet: no B grade figures)
  // MB4: earns = what the priced loom-days with a loom cost earn (fcEarns), over earns_n loom-days, earns_ld a loom a day; never less a loom cost not recovered (a loom not priced earns no known figure)
  const t = {picks: 0, priced: 0, costed: 0, metres: 0, sale: 0, real: 0, bgive: 0, bm: 0, loomdays: 0, priced_ld: 0, costed_ld: 0, gaps: {},
             lc_priced: 0, lcost: 0, lc_costed: 0, lc_bgive: 0, unrec: 0, unrec_ld: 0, lc_ld: 0, lc_gaps: {}, norun_ld: 0, nopick_ld: 0, noair_ld: 0, lc_real: 0, lc_metres: 0, fmetres: 0, gp: 0};
  const bnov = new Set(), gld = new Set();
  const ld = new Set(), pld = new Set(), cld = new Set(), lld = new Set(), uld = new Set(), rld = new Set(), nld = new Set(), npld = new Set(), ald = new Set(), eld = new Set();
  // Round A7: the folded basis. fp: priced rows with A-grade folded picks; fl: of those, the rows with a loom cost profit (the
  // identity realisation − folded cost = profit holds on them exactly); U on the days that have A-grade folded picks only
  const F = {A: 0, real: 0, sale: 0, ld: new Set(), lA: 0, lreal: 0, lcost: 0, lb: 0, lg: 0, lprof: 0, lld: new Set(), U: 0, nofold: new Set(), days: new Set()};   // lb: the method before E2's own B grade (a legacy run) only; lg: B grade below A rate (E2)
  for (const r of rows) if (r.afold != null) F.days.add(r.date);
  for (const r of rows) {
    const k = r.date + '|' + r.loom;
    if (r.lcost_gap != null && F.days.has(r.date)) F.U += r.lcost_gap;
    if (!r.gap) { if (r.afold != null) { F.A += r.afold; F.real += r.real; F.sale += r.sale; F.ld.add(k); if (r.profit_lc != null) { F.lA += r.afold; F.lreal += r.real; F.lcost += r.lcost; F.lb += r.bleg ? r.bcharge : 0; F.lg += r.bleg ? 0 : r.bgive || 0; if (r.bleg) F.leg = true; F.lprof += r.profit_lc; F.lld.add(k); } } else F.nofold.add(k); }
    t.picks += r.picks; ld.add(k);
    if (r.lcost_gap != null) { t.unrec += r.lcost_gap; if (r.lcost_gap > 0) { uld.add(k); if (r.gap === 'no picks' || r.gap === 'no picks woven') npld.add(k); } if (r.lrun) rld.add(k); }   // Round A3: picks with no run minutes are not a loom-day running
    if (r.gap) { t.gaps[r.gap] = (t.gaps[r.gap] || 0) + r.picks; continue; }
    t.priced += r.picks; t.metres += r.metres; t.fmetres += r.fmetres ?? r.metres; t.sale += r.sale; t.real += r.real; pld.add(k);   // Round A7: fmetres = folded metres (sale value is on them)
    if (r.guess) { t.gp += r.picks; gld.add(k); }   // Round GL1: priced on a guessed link
    t.bgive += r.bgive || 0; t.bm += r.bv ? r.bmv || 0 : 0; if (!r.costed && !r.bleg) bnov.add(k);
    if (r.costed) { t.costed += r.picks; cld.add(k); }
    if (fcEarns(r) != null) { t.earns = (t.earns || 0) + fcEarns(r); eld.add(k); }   // MB4
    if (r.profit_lc != null) { t.lc_costed += r.picks; t.lc_priced += r.profit_lc; t.lcost += r.lcost; t.lc_real += r.real; t.lc_bgive += r.bgive || 0; lld.add(k); if (r.lrun) rld.add(k); if (r.lc_norun) nld.add(k); }
    else if (r.lc_gap) { t.lc_gaps[r.lc_gap] = (t.lc_gaps[r.lc_gap] || 0) + r.picks; if (r.lc_gap === FC_NOAIR) ald.add(k); }
  }
  const sz = fcLds(rows);   // WD3
  t.loomdays = sz(ld); t.priced_ld = sz(pld); t.costed_ld = sz(cld); t.bnov_ld = sz(bnov);
  // Round GL1 (design 3.4): gp = the priced picks resting on a guessed link, guess_ld their loom-days, guessed = their share of
  // the priced picks (0 with none); every figure worked from these rows carries it
  t.guess_ld = sz(gld); t.guessed = t.priced > 0 ? t.gp / t.priced : 0;
  t.coverage = t.picks ? t.priced / t.picks : null;
  t.cost_coverage = t.picks ? t.costed / t.picks : null;
  const pp = (rs, p) => p ? rs / p * 100 : null;
  t.sale_pp = pp(t.sale, t.priced); t.real_pp = pp(t.real, t.priced);
  // rupees per loom per day (Divyam, 10 Nov 2026): the period's rupees ÷ the loom-days they came from
  t.sale_ld = t.priced_ld ? t.sale / t.priced_ld : null; t.real_ld = t.priced_ld ? t.real / t.priced_ld : null;
  // the loom cost basis (Round Y): nothing priced with a loom cost = a gap (null), never ₹0
  t.lc_ld = sz(lld); t.unrec_ld = sz(uld); t.norun_ld = sz(nld);
  t.nopick_ld = sz(npld);   // Round A3 (risk D): the loom-days not priced that ran but wove no picks, named apart from those not priced
  if (!withU) { t.unrec = 0; t.unrec_ld = 0; t.nopick_ld = 0; }
  t.lc_run_ld = withU ? sz(new Set([...rld, ...[...lld].filter((k) => !nld.has(k))])) : sz(lld);
  // MB1: noair_ld = the priced loom-days that ran with no CFM reading and so are in neither side of the profit (their loom cost is not known);
  // lc_real = the realisation of the loom-days the profit is on
  t.noair_ld = sz(new Set([...ald].filter((k) => !rld.has(k) && !lld.has(k))));
  t.profit_lc = t.lc_ld ? t.lc_priced - t.unrec : null;
  t.earns_n = sz(eld); t.earns = t.earns_n ? t.earns : null; t.earns_ld = t.earns_n ? t.earns / t.earns_n : null;   // MB4
  // Round A7: every per-pick realisation and profit is per A-grade folded pick (design 2026-11-25). real_pp stays the
  // realisation per woven pick (now after shrinkage), used inside the rupee valuations only (lost picks × it); no screen shows
  // it as "per pick". A ≤ 0 or no folding figures = a gap (null), never 0.
  const U = withU ? F.U : 0, fp = (v, a) => a > 0 ? v / a * 100 : null;
  t.afold = F.A; t.fp_ld = sz(F.ld); t.nofold_ld = sz(F.nofold); t.afold_lc = F.lA; t.fl_ld = sz(F.lld); t.unrec_fp = U;
  t.real_fp = F.ld.size ? fp(F.real, F.A) : null; t.sale_fp = F.ld.size ? fp(F.sale, F.A) : null;
  t.real_fp_lc = F.lld.size ? fp(F.lreal, F.lA) : null;
  t.cost_fp = F.lld.size ? fp(F.lcost + F.lb, F.lA) : null;
  t.cost_fp_u = F.lld.size ? fp(F.lcost + F.lb + U, F.lA) : null;
  t.profit_fp = F.lld.size ? fp(F.lprof - U, F.lA) : null;
  // Round E2 push 2: B grade below A rate per folded pick, over the same loom-days (the waterfall's step; Costing's Realisation
  // against cost per pick line). A legacy run (before E2) has none: a gap, never 0.
  t.bgive_fp = F.lld.size && F.lA > 0 && !F.leg ? fp(F.lg, F.lA) : null;
  t.profit_lc_pp = t.lc_ld ? t.profit_fp : null;
  t.profit_lc_ld = t.lc_ld && t.lc_run_ld ? t.profit_lc / t.lc_run_ld : null;
  t.lc_coverage = t.picks ? t.lc_costed / t.picks : null;
  // Round A3 (risk C): nothing priced with a loom cost, but looms ran: profit stays a gap, the loom cost not recovered is shown
  // with it (unrec_only), and anything that adds days up (a week, the month) counts it, as fcSum over those days does
  t.unrec_only = !t.lc_ld && t.unrec > 0;
  return t;
}
// One analysis row re-worked at f times its picks (the Benchmark / Best / Target views): metres, sale value, realisation
// and B grade metres scale with the picks; on the loom cost basis the loom-day's loom cost stays
// as it was (Round Y, decision 4: a loom costs the same for the day however fast it runs) and only B grade scales.
function fcScaleRow(r, f) {
  const sc = (v) => typeof v === 'number' && isFinite(v) ? v * f : v;
  // Round A7: A-grade folded picks scale with the picks (its B grade and cut piece picks scale too, as Folded cost by quality's reference)
  // Round E2 (design section 3): its B grade metres scale with the picks and are valued by the same rule (bgive scales)
  const o = Object.assign({}, r, {picks: sc(r.picks), metres: sc(r.metres), sale: sc(r.sale), real: sc(r.real), sale0: sc(r.sale0), real0: sc(r.real0), fmetres: sc(r.fmetres), bcharge: sc(r.bcharge),
    afold: sc(r.afold), afB: sc(r.afB), afC: sc(r.afC), bm: sc(r.bm), bsp: sc(r.bsp), bmv: sc(r.bmv), bgive: sc(r.bgive), bg0: sc(r.bg0), pv0: sc(r.pv0)});
  if (r.profit_lc != null) o.profit_lc = o.real - r.lcost - (r.bleg ? o.bcharge : 0);
  return o;
}
function fcGroup(rows, key, withU = false) {
  const g = new Map();
  for (const r of rows) { const k = key(r); if (k == null) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  return [...g.entries()].map(([k, rs]) => Object.assign({key: k, rows: rs}, fcSum(rs, withU)));
}

// ---- MB13A (28 Dec 2026; app audit change 14): the loom-days no price covers, as Fix asks for them. rows: the loom-days as fcAnalyse gives them; T: the last day; from: the first of the days a head group is still asked for
// in, so one whose last day on the looms is before it is not; names: (row) → the names of a loom-day with no head group. No money: picks and looms only.
// hg: by head group and width, only while the reason still stood on its last day on the looms ({w, root, hg, why, go: where it is put right, last, looms: that day's, now: the last day's, n, picks, pf, since}: n and picks are every
// loom-day with that reason, pf how many of them are plant figures); why: 'head group|width' → why its last day has no price, null when it has one; day: the loom-days of the names with no head group, each {k, date, loom, picks, pf: the plant's own figure of a missing reading, names}; kept: the looms of
// the last day on a head group set as not to be valued; rest: why → the looms of the last day with no price for a reason that no name, link or approval settles
const fcLoomNos = (R) => [...new Set(R.map((r) => +r.loom))].sort((a, b) => a - b);
function fcUnpriced(rows, T, from, names = (r) => r.styles || []) {
  const by = new Map(), day = [], kept = new Set(), rest = new Map(), hg = [], whys = new Map();
  for (const r of rows || []) {
    if (r.date > T || !(r.picks > 0)) continue;
    const no = fcNoPrice(r);
    if (r.hg === 'Unassigned') { if (no) day.push({k: day.length, date: r.date, loom: r.loom, picks: r.picks, pf: !!r.plant, names: names(r)}); continue; }
    const k = `${r.hg0 || r.hg}|${r.width}`, g = by.get(k) || {w: String(r.width), root: r.hg0 || r.hg, hg: r.hg, last: '', all: []}; by.set(k, g); if (r.date >= g.last) { g.last = r.date; g.hg = r.hg; }
    if (no) g.all.push(r);
  }
  for (const [k, g] of by) {
    const S = g.all.filter((r) => r.date === g.last), why = S.length ? [...S.reduce((m, r) => m.set(r.gap, (m.get(r.gap) || 0) + r.picks), new Map())].sort((a, b) => b[1] - a[1])[0][0] : null; whys.set(k, why); if (!S.length || g.last < from) continue;
    const go = FC_GAP_GO(why), R = g.all.filter((r) => r.gap === why), looms = fcLoomNos(S);
    if (/^not valued/.test(why)) { if (g.last === T) looms.forEach((l) => kept.add(l)); continue; }   // set by a person: nothing to ask
    if (['links', 'approvals', 'masters'].includes(go)) hg.push({w: g.w, root: g.root, hg: g.hg, why, go, last: g.last, looms, now: g.last === T ? looms : [], n: R.length, picks: R.reduce((a, r) => a + r.picks, 0), pf: R.filter((r) => r.plant).length, since: R.map((r) => r.date).sort()[0]});
    else if (g.last === T) rest.set(why, [...(rest.get(why) || []), ...looms].sort((a, b) => a - b));
  }
  return {hg, why: whys, day, kept: [...kept].sort((a, b) => a - b), rest};
}
// The loom-days of one name in it, by its Style-map key (fcStyleKey), as the loom files write a name in more than one way (%20 for a space, a stray dash or space, small letters): {n, picks, pf: how many are plant figures, now: its looms on the last day, keys: their places in day}
function fcNameUnpriced(X, name, T) {
  const k = fcStyleKey(name), R = X ? X.day.filter((x) => x.names.some((s) => fcStyleKey(s) === k)) : [];
  return {n: R.length, picks: R.reduce((a, x) => a + x.picks, 0), pf: R.filter((x) => x.pf).length, now: fcLoomNos(R.filter((x) => x.date === T)), keys: R.map((x) => x.k)};
}
// The picks behind the whole list: every head group's, and the loom-days of the names asked for (keys: a list of their places), one with two names once
const fcUnpricedPicks = (X, keys) => X.hg.reduce((a, g) => a + g.picks, 0) + [...new Set(keys)].reduce((a, k) => a + X.day[k].picks, 0);
// How many plant figures of missing readings are in those picks
const fcUnpricedPlant = (X, keys) => X.hg.reduce((a, g) => a + g.pf, 0) + [...new Set(keys)].filter((k) => X.day[k].pf).length;

// ---- R1 (11 Nov 2026): coverage, the per-pick waterfall, product ranking, lost realisation, approval markers.
// Coverage of a set of rows as one bar: costed (priced with profit), priced only (no costing day yet) and gap picks, with
// every gap reason, its picks and where it is put right ('links' = Head-group links, 'approvals' = Approvals, 'masters' = Fabric
// masters, 'costing' = the Costing tab). Never zero and never guessed: a reason is listed with its picks, not valued.
const FC_GAP_GO = (reason) => reason === FC_PFNAME ? 'actions' : /^(unlinked style|no (greige|RFD) record linked|not valued|styles linked to different)/.test(reason) ? 'links'
  : /^(no folding shortage|no folded cost for its B grade)/.test(reason) ? 'costing' : /^(no sale rate|no yarn cost)/.test(reason) ? 'approvals' : /^(fabric not in the masters|retired fabric|linked .* record is now|no PPI)/.test(reason) ? 'masters' : null;
function fcCoverage(rows) {
  const t = fcSum(rows);
  const reasons = Object.entries(t.gaps).filter(([, picks]) => picks > 0).map(([reason, picks]) => ({reason, picks, share: t.picks ? picks / t.picks : 0, go: FC_GAP_GO(reason)})).sort((a, b) => b.picks - a.picks);
  const uncosted = t.priced - t.costed;
  if (uncosted > 1e-9) reasons.push({reason: 'no costing day yet (priced, no profit)', picks: uncosted, share: t.picks ? uncosted / t.picks : 0, go: 'costing', soft: true});
  // Round Y: the loom cost of running loom-days that are not priced (U, by reason), and loom-days with picks but no run minutes (D2)
  const ur = new Map(), uld = new Map();
  for (const r of rows) if (r.lcost_gap > 0) { const why = r.gap || 'not priced'; ur.set(why, (ur.get(why) || 0) + r.lcost_gap); if (!uld.has(why)) uld.set(why, new Set()); uld.get(why).add(r.date + '|' + r.loom); }
  const unrec = [...ur.entries()].map(([reason, rs]) => ({reason, rs, ld: uld.get(reason).size, go: reason === 'no fabric record' ? null : FC_GAP_GO(reason)})).sort((a, b) => b.rs - a.rs);
  return {picks: t.picks, priced: t.priced, costed: t.costed, gap: t.picks - t.priced, coverage: t.coverage, cost_coverage: t.cost_coverage, loomdays: t.loomdays, priced_ld: t.priced_ld, reasons,
          unrec, unrec_rs: t.unrec, unrec_ld: t.unrec_ld, norun_ld: t.norun_ld, lc_gaps: t.lc_gaps, guess_picks: t.gp, guess_ld: t.guess_ld};
}
// Sale → yarn → conversion → B grade → profit, in paise per pick, over the costed rows only (so the steps add up exactly to
// the profit shown). yarn = sale − realisation (the standard yarn cost), conversion = the folded cost per pick without B
// grade, B grade = the loom's own charge. Rupees are returned too. null when nothing is costed.
// Round Y, basis 'lc' (the loom cost basis, the default on screen): Sale → Yarn → Loom cost → B grade → Unpriced looms (U)
// → Profit, over the rows with a loom cost profit; U = the loom cost of the running loom-days among rows that are not priced,
// so pass the floor's or one width's rows (D3); withU false (one loom or head group) leaves U out.
// Round A7 (design, section 3): on the loom cost basis every step is ÷ the A-grade folded picks of the rows with a loom cost
// profit (picks = those A-grade folded picks; a row without them is left out, nofold_ld), with Realisation as a subtotal and
// the loom cost not recovered (U, on the days that have A-grade folded picks) as its own step: Sale value → Yarn →
// Realisation → Loom cost → B grade → Loom cost not recovered → Profit. null when no row has both.
function fcWaterfall(rows, basis, withU = true) {
  if (basis !== 'lc') return null;   // Round A9 (point 10): the old per pick basis is gone; the loom cost basis is the only one
  const R = rows.filter((r) => r.profit_lc != null && r.picks > 0 && r.afold != null);
  if (!R.length) return null;
  // Round E2 (call 2): sale value and realisation at A grade's rate on every folded metre, then the step "B grade below A rate"
  // (the sale value its B grade gives up, r.bgive) in place of the B grade cost step, so the loss stays visible and the steps
  // still add up to the profit (realisation − loom cost). A legacy run (before E2) keeps its B grade cost step.
  const s = {basis: 'lc', picks: 0, woven: 0, sale: 0, yarn: 0, real: 0, conv: 0, bgrade: 0, unrec: 0, unrec_ld: 0, profit: 0, loomdays: new Set(R.map((r) => r.date + '|' + r.loom)).size,
             nofold_ld: new Set(rows.filter((r) => r.profit_lc != null && r.afold == null).map((r) => r.date + '|' + r.loom)).size};
  for (const r of R) { const g = r.bleg ? 0 : r.bgive || 0; s.picks += r.afold; s.woven += r.picks; s.sale += r.sale + g; s.yarn += r.sale - r.real; s.real += r.real + g; s.conv += r.lcost; s.bgrade += r.bleg ? r.bcharge : g; s.profit += r.profit_lc; }
  // numbers review (Round A7): U on every day with A-grade folded picks, as fcSum takes it
  if (withU) { const days = new Set(rows.filter((r) => r.afold != null).map((r) => r.date)), u = new Set(); for (const r of rows) if (r.lcost_gap > 0 && days.has(r.date)) { s.unrec += r.lcost_gap; u.add(r.date + '|' + r.loom); } s.unrec_ld = u.size; s.profit -= s.unrec; }
  if (!(s.picks > 0)) return null;
  const pp = (v) => v / s.picks * 100;
  s.pp = {sale: pp(s.sale), yarn: pp(s.yarn), real: pp(s.real), conv: pp(s.conv), bgrade: pp(s.bgrade), unrec: pp(s.unrec), profit: pp(s.profit)};
  const leg = R.some((r) => r.bleg);   // Round E2 push 2: the totals named at A grade's rate (B grade below A rate is the next step)
  s.steps = [{label: leg ? 'Sale value' : 'Sale at A rate', v: s.pp.sale, total: true}, {label: 'Yarn', v: -s.pp.yarn}, {label: leg ? 'Realisation' : 'Realisation at A rate', v: s.pp.real, total: true}, {label: 'Loom cost', v: -s.pp.conv}, {label: leg ? 'B grade' : 'B grade below A rate', v: -s.pp.bgrade}, {label: 'Loom cost not recovered', v: -s.pp.unrec}, {label: 'Profit', v: s.pp.profit, total: true}];
  return s;
}
// Round C2a (Divyam, 28 Nov 2026, audit #17): the sale value to profit bridge as drawn. A step that rounds to 0.00 paise is
// left out of the chart and named (zero); the last total (profit) is marked res, so it is coloured by its sign. tail: the
// same steps from Realisation on (a second, zoomed bridge: Realisation → loom cost → B grade → loom cost not recovered →
// Profit), whose bars are big enough to read on their own axis.
function fcWfDraw(steps, dec = 2) {
  if (!steps || !steps.length) return null;
  const r = (v) => Math.abs(v) < 0.5 * Math.pow(10, -dec);
  const S = steps.map((x, i) => i === steps.length - 1 && x.total ? {...x, res: true} : x);
  const zero = S.filter((x) => !x.total && r(x.v)).map((x) => x.label), kept = S.filter((x) => x.total || !r(x.v));
  const i = kept.findIndex((x) => x.total && /^Realisation/.test(x.label));
  return {steps: kept, zero, tail: i >= 0 ? kept.slice(i) : null};
}
// Products (or head groups) ranked by profit a loom a day on the loom cost basis (Round A4, Divyam, 24 Nov 2026; realisation
// a loom a day where nothing has a loom cost profit), with the plant average over the same rows as the reference.
// key: (row) => the group key. Each group is By head group's figure (fcGroup, withU false: priced rows only, never U).
function fcRank(rows, key) {
  const all = fcSum(rows);
  const g = fcGroup(rows.filter((r) => key(r) != null && !r.gap), key).map((x) => Object.assign(x, {widths: [...new Set(x.rows.map((r) => r.width))].sort()}));
  const v = (x) => x.lc_ld ? x.profit_lc_ld : null;
  g.sort((a, b) => (v(b) ?? b.real_ld ?? -1e18) - (v(a) ?? a.real_ld ?? -1e18) || b.priced - a.priced);
  return {groups: g, plant: {real_ld: all.real_ld, profit_lc_ld: all.lc_ld ? all.profit_lc_ld : null, priced: all.priced, lc_costed: all.lc_costed}};
}
// The best product per loom type (Effective RPM): for each width, the product with the highest profit a loom a day on the
// loom cost basis (Round A4; realisation a loom a day where no product on that width has a loom cost profit), with its
// figure (₹ a loom a day) and how many loom-days it rests on.
function fcBestByWidth(rows, key) {
  const out = {};
  for (const w of [...new Set(rows.map((r) => r.width))].sort()) {
    const R = fcRank(rows.filter((r) => r.width === w), key).groups.filter((g) => g.priced > 0);
    if (!R.length) continue;
    const costed = R.some((g) => g.lc_ld > 0);
    const best = R.filter((g) => !costed || g.lc_ld > 0)[0];
    out[w] = {key: best.key, by: costed ? 'profit' : 'realisation', value: costed ? best.profit_lc_ld : best.real_ld, loomdays: costed ? best.lc_ld : best.priced_ld, of: R.length};
  }
  return out;
}
// Round C3 (audit #46): Best product per loom type as bars: for each width, every priced product's figure a loom a day, ranked,
// on the same basis fcBestByWidth picks the best on: profit a loom a day on the loom cost basis where any product on that width
// has a loom cost profit (the products with none are named, never drawn as ₹0), else realisation a loom a day. best: the key
// fcBestByWidth picks, so the first bar is the note's best product.
function fcWidthRank(rows, key) {
  const out = {}, B = fcBestByWidth(rows, key);
  for (const w of Object.keys(B)) {
    const R = fcRank(rows.filter((r) => r.width === w), key).groups.filter((g) => g.priced > 0), by = B[w].by;
    const has = (g) => by === 'profit' ? g.lc_ld > 0 && g.profit_lc_ld != null : g.real_ld != null;
    out[w] = {by, best: B[w].key, rows: R.filter(has).map((g) => ({key: g.key, v: by === 'profit' ? g.profit_lc_ld : g.real_ld, loomdays: by === 'profit' ? g.lc_ld : g.priced_ld})),
      none: R.filter((g) => !has(g)).map((g) => g.key)};
  }
  return out;
}
// Lost picks of one loom-day, the Actions tab's way (10 Nov 2026): below the efficiency line, the minutes short of it at
// the loom's own RPM; below the RPM reference by more than its tolerance, the RPM short × run minutes. x: {run, stop, rpm,
// eff} (minutes, RPM, %); refs: {effLine, rpmBm, rpmTg, tolPct}. Machine picks; the caller applies the panna factor and
// ÷ 39.37 for the costing basis.
function fcLostPicks(x, refs) {
  const run = x.run || 0, stop = x.stop || 0, rpm = x.rpm || 0;
  const eff = x.eff != null ? x.eff : (run + stop ? 100 * run / (run + stop) : null);
  let effMin = 0, effPicks = 0, rpmRef = null, rpmPicks = 0;
  if (eff != null && refs.effLine != null && eff < refs.effLine) { effMin = Math.max(0, refs.effLine / 100 * (run + stop) - run); effPicks = effMin * rpm; }
  const tol = (v) => v * (refs.tolPct == null ? 3 : refs.tolPct) / 100;
  const offB = refs.rpmBm != null && rpm < refs.rpmBm - tol(refs.rpmBm), offT = refs.rpmTg != null && rpm < refs.rpmTg - tol(refs.rpmTg);
  if (offB || offT) { rpmRef = Math.max(offB ? refs.rpmBm : 0, offT ? refs.rpmTg : 0); rpmPicks = (rpmRef - rpm) * run; }
  return {effMin, effPicks, rpmRef, rpmPicks, picks: effPicks + rpmPicks};
}
// Lost realisation: every loom-day's lost picks (costing basis) × that loom-day's realisation paise per pick, from the
// analysis rows of the same day, loom and head group. lost: [{date, loom, hg, width, picks, effPicks, rpmPicks}] with picks on
// the costing basis. A loom-day the analysis could not price keeps its lost picks but no rupees (a gap, never zero).
function fcLostRealisation(rows, lost) {
  const pp = new Map();
  for (const r of rows) {
    if (r.gap || !r.picks) continue;
    const k = r.date + '|' + r.loom + '|' + r.hg, o = pp.get(k) || {real: 0, picks: 0};
    o.real += r.real; o.picks += r.picks; pp.set(k, o);
  }
  const out = (lost || []).map((l) => {
    const o = pp.get(l.date + '|' + l.loom + '|' + l.hg), rate = o && o.picks ? o.real / o.picks * 100 : null;
    return Object.assign({}, l, {real_pp: rate, rs: rate == null ? null : l.picks * rate / 100, rs_eff: rate == null ? null : (l.effPicks || 0) * rate / 100, rs_rpm: rate == null ? null : (l.rpmPicks || 0) * rate / 100});
  });
  const sum = (L) => {
    const t = {picks: 0, valued: 0, rs: 0, rs_eff: 0, rs_rpm: 0, loomdays: new Set(L.map((l) => l.date + '|' + l.loom)).size, n: L.length};
    for (const l of L) { t.picks += l.picks; if (l.rs != null) { t.valued += l.picks; t.rs += l.rs; t.rs_eff += l.rs_eff; t.rs_rpm += l.rs_rpm; } }
    t.coverage = t.picks ? t.valued / t.picks : null;
    return t;
  };
  const by = (key) => { const g = new Map(); for (const l of out) { const k = key(l); if (!g.has(k)) g.set(k, []); g.get(k).push(l); } return [...g.entries()].map(([k, L]) => Object.assign({key: k}, sum(L))).sort((a, b) => b.rs - a.rs || b.picks - a.picks); };
  return {rows: out, total: sum(out), byLoom: by((l) => l.loom), byHg: by((l) => l.hg + '|' + l.width), daily: by((l) => l.date).sort((a, b) => a.key.localeCompare(b.key))};
}
// Days a money approval took effect, from fm_history rows (for the dashed markers on the trend): an approval of a money
// field, a rate removal, a retirement or an undo of one of those, on its effective-from date.
const FC_MONEY_FIELDS = new Set(FC_SALE.concat(['ppi', 'reed', 'reed_space_in', 'greige_width_in', 'warp_shortage_pct', 'weft_shortage_pct', 'lines', 'finish', 'rate', 'kind', 'base_yarn_id', 'count', 'count_unit', 'tpm_delta', 'status', '_src']));
function fcApprovalDays(hist) {
  const out = new Map();
  for (const h of hist || []) {
    if (!h.eff_from) continue;
    const money = h.action === 'approved' ? FC_MONEY_FIELDS.has(h.field) : /^(rate removed|retired|undone|added as a new fabric|linked to existing fabric)$/.test(h.action || '');
    if (!money) continue;
    const d = String(h.eff_from).slice(0, 10), title = (h.detail && h.detail.title) || [h.action, h.field].filter(Boolean).join(' ');
    if (!out.has(d)) out.set(d, []); out.get(d).push(title);
  }
  return [...out.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, items]) => ({date, n: items.length, text: items.length === 1 ? items[0] : `${items.length} approvals`}));
}

// ---- 12 Nov 2026: realisation against production, break-even per loom, priority valuation, the quality mix.
// Realisation at an effective RPM (Divyam, 12 Nov 2026: there is no typed realisation target; the target is the production
// at the target effective RPM × the per-pick realisation, and benchmark and best are worked the same way): erpm × the same
// run + stop minutes × the panna factor = fabric picks, ÷ 39.37 = the costing basis, × realisation paise per pick ÷ 100.
// null when any input is missing.
function fcRealAtErpm(erpm, minutes, pf, realPp) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  if (!n(erpm) || !n(minutes) || !n(realPp) || !(minutes > 0)) return null;
  return erpm * minutes * (n(pf) ? pf : 1) / FC_PICKS_PER_INCH * realPp / 100;
}
// Round W (Divyam, 17 Nov 2026): a beam is priced on its warp-stop minutes, not every stop (the Toyota report's "Warp (min)").
// Each of the beam's loom-days: warp minutes × the loom-day's RPM × its panna factor = fabric picks lost to warp stops,
// ÷ 39.37 = the costing basis, × that loom-day's realisation paise per pick ÷ 100. A loom-day with no warp minutes (a file
// read before 17 Nov and not yet read back, or one without the column) is a gap: out of the minutes, picks and rupees and
// counted, never 0. A loom-day with minutes the analysis cannot price is in the minutes and picks, not the rupees.
// days: [{warp_min, rpm, pf, realPp}] → {min, picks, rs, timed, priced, days}; min/picks null when no day has minutes,
// rs null when no day is priced.
function fcBeamWarpLoss(days) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  let min = 0, picks = 0, rs = 0, timed = 0, priced = 0;
  for (const d of days || []) {
    if (!n(d.warp_min) || d.warp_min < 0) continue;
    timed++; min += d.warp_min;
    const p = d.warp_min * (n(d.rpm) ? d.rpm : 0) * (n(d.pf) ? d.pf : 1) / FC_PICKS_PER_INCH;
    picks += p;
    if (n(d.realPp)) { rs += p * d.realPp / 100; priced++; }
  }
  return {min: timed ? min : null, picks: timed ? picks : null, rs: priced ? rs : null, timed, priced, days: (days || []).length};
}
// BM chain BM4 (Divyam, 22 Dec 2026; beam balance design 5.7): realisation lost to beam stops, the method above on standing minutes: minutes × the
// RPM of the loom's last running shift × its panna factor ÷ 39.37 × that loom-day's realisation paise per woven pick ÷ 100. rows: [{min, rpm, pf,
// realPp}] (beamLossRows, calc.js, with the realisation put on each). A row with no RPM or not priced is a gap: its minutes are counted in gap, its
// rupees never as 0. → {min, picks (null when nothing can be worked), rs (null when there are minutes and none is priced; 0 with no standing at all),
// gap (minutes not valued)}
function fcStandLoss(rows) {
  const n = (v) => typeof v === 'number' && isFinite(v); let min = 0, picks = 0, rs = 0, gap = 0, pm = 0;
  for (const r of rows || []) {
    if (!n(r.min) || r.min <= 0) continue;
    min += r.min; const p = n(r.rpm) ? r.min * r.rpm * (n(r.pf) ? r.pf : 1) / FC_PICKS_PER_INCH : null;
    if (p != null) { picks += p; pm += r.min; }
    if (p != null && n(r.realPp)) rs += p * r.realPp / 100; else gap += r.min;
  }
  return {min, picks: min > 0 && !pm ? null : picks, rs: min > 0 && min - gap <= 1e-9 ? null : rs, gap};
}
// Round C (Divyam, 17 Nov 2026): the 7-day realisation lines (sidebar, loom dashboard). For each date, the realisation per pick
// of the rows kept (As sold rows from fcAnalyse; `keep` picks a loom or both widths): the day's realisation ÷ its priced
// picks × 100, with the share of picks priced. A day with nothing priced is null (a gap in the line, never 0).
// → [{date, real_pp, real, coverage}]
// Round A4: with the day's profit per pick on the loom cost basis too (profit_pp; null when no loom-day has one). withU false
// for one loom or head group (its own loom-days not priced stay a gap, never taken off), true for the floor.
function fcRealSeries(rows, dates, keep, withU = true) {
  return (dates || []).map((date) => {
    const t = fcSum((rows || []).filter((r) => r.date === date && (!keep || keep(r))), withU);
    // Round A7: real_fp and profit_pp per A-grade folded pick (a day with no costing has none: a gap in the line)
    return {date, real_pp: t.priced ? t.real_pp : null, real_fp: t.priced ? t.real_fp : null, real: t.priced ? t.real : null, coverage: t.picks ? t.coverage : null, profit_pp: t.lc_ld ? t.profit_lc_pp : null, profit: t.lc_ld ? t.profit_lc : null,
            nofold: !!t.priced && t.real_fp == null};
  });
}
// Break-even realisation per loom per day (Divyam, 12 Nov 2026): the day's cost ÷ the looms running; the cost is fcBeCost's
// (OPEX + cut piece loss on the chosen basis, Round Y D1 a; Round B2; Round E2: no net B grade), the looms those with any run time.
function fcBreakEven(cost, looms) { return typeof cost === 'number' && isFinite(cost) && looms > 0 ? cost / looms : null; }
// Over break-even (MB1, Divyam 25 Dec 2026, app audit change 2; it replaces "over the priced looms only" of 28 Nov): the profit (loom
// cost) a loom a day over EVERY loom that ran, so the gap × those looms is the Profit tile, on every screen, in the brief and in the
// bot. A loom with no price still costs money: it brings no realisation and its cost counts; it is named beside the figure (np).
// A priced loom with no CFM reading (or, MB2, with a shift's reading missing) has no loom cost profit (Round Y), so it is in neither the profit nor the looms it is shared over,
// here as on the Profit tile; it is named too (na), and its realisation is left out of real with it.
// t = fcSum of the day's (or period's) rows, both widths; running = the looms running (loom-days over a period), used only where no
// loom has a loom cost profit. real = the realisation shared over the same looms (n), for the line drawn beside break-even: real − the
// cost of those looms = over, and with na 0 that cost a loom is the break-even. Nothing priced = a gap (null), never ₹0.
function fcOverBe(t, running) {
  if (!t) return {over: null, real: null, n: 0, np: 0, na: 0};
  const n = t.lc_ld ? t.lc_run_ld : running > 0 ? running : 0;
  return {over: t.profit_lc_ld, real: t.priced_ld && n > 0 ? (t.lc_ld ? t.lc_real : t.real) / n : null, n, np: t.unrec_ld, na: t.lc_ld ? t.noair_ld : 0};
}
// what the gap is shared over, in one wording on every screen, in the brief and in the bot: "all 72 looms that ran, 3 looms not priced";
// "71 of the 72 looms that ran, 1 loom with no CFM reading left out". day: one day (looms), else a period (loom-days)
function fcOverTxt(t, day) {
  const u = day ? 'loom' : 'loom-day', r = (v) => Math.round(v), n = t ? t.lc_run_ld : 0, a = t ? t.noair_ld || 0 : 0, np = fcNpTxt(t, day);
  return `${a ? `${r(n)} of the ${r(n + a)}` : `all ${r(n)}`} ${u}s that ran${np ? `, ${np}` : ''}${a ? `, ${a} ${u}${a === 1 ? '' : 's'} with no CFM reading left out` : ''}`;
}
// "3 looms not priced" (one day) / "3 loom-days not priced" (a period); the looms that wove no picks named apart, as on the Profit tile; '' for none
function fcNpTxt(t, day) {
  const u = day ? 'loom' : 'loom-day', n = t ? t.unrec_ld : 0, z = t ? t.nopick_ld || 0 : 0, s = (k) => `${k} ${u}${k === 1 ? '' : 's'}`;
  return !n ? '' : !z ? `${s(n)} not priced` : n > z ? `${s(n)}: ${n - z} not priced, ${z} with no picks woven` : `${s(z)} with no picks woven`;
}
// Round Y, D1 a (Divyam, 23 Nov 2026): the break-even's cost is the loom cost basis's own, on the day passed (Round B2: the
// chosen basis). Round E2 (29 Nov 2026, design section 3): OPEX + cut piece loss (the loom cost method's pool); net B grade
// leaves it (B grade is valued in sale value). bnet stays as information. null when the day has no such costing.
function fcBeCost(day) {
  const k = fcCostDay(day); if (!k) return null;
  const pool = k.base * day.afold * 1e5;   // Round A3 (Divyam, 24 Nov 2026; Q3): the loom cost method's own total, on the day's basis
  return {total: pool, pool, bnet: k.bnet};
}
// MB5 (app audit change 33): what a ticked job brought in rupees a day. rows: tickEffect's ({loom, d (picks a whole day more), on: [{date, hg}] (both sides' days)});
// at(date, loom, hg) → that loom-day's totals {priced (its priced picks), real (their realisation), gp (its picks priced on a guessed link)} or null. Each loom's picks ×
// its own realisation per priced pick over both sides, so a change of price is not taken for a better loom, and a day not priced is left out, never ₹0
// → {v, pp: [each loom's paise a pick], guessed (the share of the priced picks on a guessed link), guess_ld (its loom-days)}; null when a loom has no priced day
function fcTickRs(rows, at) {
  let v = 0, P = 0, gp = 0, ld = 0; const pp = [];
  for (const r of rows || []) {
    const F = r.on.map((x) => at(x.date, r.loom, x.hg)).filter((x) => x && x.priced > 0 && fwOk(x.real)), p = F.reduce((a, x) => a + x.priced, 0); if (!(p > 0)) return null;
    const m = F.reduce((a, x) => a + x.real, 0) / p; v += r.d * m; pp.push(100 * m); P += p;
    for (const x of F) if (x.gp > 0) { gp += x.gp; ld++; }
  }
  return pp.length ? {v, pp, guessed: gp / P, guess_ld: ld} : null;
}
// What fixing a loom is worth a day (Actions, "Work on these first"), with the quality's realisation factored in: lost picks
// (costing basis) at that loom-day's realisation per pick where it is priced, else at the cost per pick that runs whether
// or not the loom weaves (the fixed + attendance-following paise per pick), plus the air and pressure rupees.
// o: {picks, realPp, costPp, rsAir, rsPress}. by: 'realisation' | 'cost' | null (nothing to value the picks at).
function fcPrioValue(o) {
  const picks = o.picks || 0, n = (v) => typeof v === 'number' && isFinite(v);
  const by = !(picks > 0) ? null : n(o.realPp) ? 'realisation' : n(o.costPp) ? 'cost' : null;
  const rsPicks = by === 'realisation' ? picks * o.realPp / 100 : by === 'cost' ? picks * o.costPp / 100 : 0;
  return {by, rsPicks, rs: rsPicks + (o.rsAir || 0) + (o.rsPress || 0)};
}
// CQ chain CQ3 (23 Dec 2026): each loom's realisation per woven pick on a quality over priced rows [{loom, width, hg, picks (costing picks), real (₹), gap, guess}]:
// Map 'loom|width|quality' → {pp (paise), picks, gp (the picks priced on a guessed link), gd (their loom-days)}; Σ ÷ Σ; one with no priced pick has no entry (a gap, never ₹0)
function wfPp(rows) {
  const t = new Map();
  for (const r of rows || []) { if (r.gap || !(r.picks > 0) || !(typeof r.real === 'number' && isFinite(r.real))) continue; const k = `${r.loom}|${r.width}|${r.hg}`, o = t.get(k) || {picks: 0, real: 0, gp: 0, gd: 0}; o.picks += r.picks; o.real += r.real; if (r.guess) { o.gp += r.picks; o.gd++; } t.set(k, o); }
  for (const o of t.values()) o.pp = 100 * o.real / o.picks;
  return t;
}
// The quality mix behind a weighted realisation per pick: each head group's priced picks, its own realisation per pick and
// its share of the priced picks; pp = Σ (share × its paise per pick) = Σ realisation ÷ Σ priced picks. Gap rows are left out.
function fcQualityMix(rows, key) {
  const k = key || ((r) => r.hg + '|' + r.width);
  const g = fcGroup(rows.filter((r) => !r.gap), k), tot = g.reduce((a, x) => a + x.priced, 0);
  const mix = g.map((x) => ({key: x.key, picks: x.priced, real_pp: x.real_pp, real_fp: x.real_fp, share: tot ? x.priced / tot : null})).sort((a, b) => b.picks - a.picks);   // Round A7: real_fp per A-grade folded pick, for showing
  return {mix, picks: tot, pp: tot ? mix.reduce((a, x) => a + x.share * x.real_pp, 0) : null};
}

// ---- the impact preview of one change: the analysis over the change's window, with and without it, both bases.
// Returns {from, to, fabrics: [{uid, loomdays, d_real_greige, d_real_rfd, d_sale_...}], loomdays, before/after totals}.
function fcImpact(inp, edit) {
  const {M: M2, eff_from} = fcWith(inp.M, edit);
  const one = Array.isArray(edit) ? null : edit;
  const ent = !one ? null : one.table === 'rate' ? M2.rate[one.uid] : one.table === 'links' ? M2.links[one.uid] : M2[one.table][one.uid][one.field];
  const w = one ? fcWindow(ent, ent[ent.length - 1]) : {from: eff_from, to: null};
  const to = w.to && inp.to ? (w.to < inp.to ? w.to : inp.to) : (w.to || inp.to || null);
  const out = {from: w.from, to, open: !w.to, eff_from, bases: {}};
  for (const basis of ['Greige', 'RFD']) {
    // Round A7 (Divyam, answer 4): the approvals impact preview stays without shrinkage (per metre what-ifs), so no s
    // Round E2 (numbers and spec reviews): nor any B grade valuation (per metre what-ifs, unchanged): the app's inputs carry bfc
    const a = fcAnalyse(Object.assign({}, inp, {basis, from: w.from, to, s: undefined, bfc: undefined, bdate: undefined}));
    const b = fcAnalyse(Object.assign({}, inp, {M: M2, basis, from: w.from, to, s: undefined, bfc: undefined, bdate: undefined}));
    const per = new Map();
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = b[i];
      const dr = (y.real ?? 0) - (x.real ?? 0), ds = (y.sale ?? 0) - (x.sale ?? 0);   // Round A9 (point 10): no profit change (d_profit): the preview shows realisation
      const moved = Math.abs(dr) > 1e-9 || Math.abs(ds) > 1e-9 || (x.gap || '') !== (y.gap || '');
      if (!moved) continue;
      const u = y.fabric ?? x.fabric;
      const o = per.get(u) || {uid: u, loomdays: 0, d_sale: 0, d_real: 0, newly_priced: 0, newly_gap: 0};
      o.loomdays++; o.d_sale += ds; o.d_real += dr;
      if (x.gap && !y.gap) o.newly_priced++;
      if (!x.gap && y.gap) o.newly_gap++;
      per.set(u, o);
    }
    const sa = fcSum(a), sb = fcSum(b);
    out.bases[basis] = {fabrics: [...per.values()].sort((p, q) => Math.abs(q.d_real) - Math.abs(p.d_real)), before: sa, after: sb,
                        loomdays: [...per.values()].reduce((s, o) => s + o.loomdays, 0)};
  }
  return out;
}
// Case 35: a style's greige record priced above its RFD twin on day d is most likely a price on the wrong basis.
function fcTwinCheck(M, link, d) {
  if (!link || link.greige == null || link.rfd == null) return null;
  const g = fcNum(fcVal(M.sale[link.greige], 'price', d)), r = fcNum(fcVal(M.sale[link.rfd], 'price', d));
  return g != null && r != null && g > r ? {greige: g, rfd: r} : null;
}
// Fabrics that use a yarn (directly or as a TPM yarn's base) on day d, for the "which fabrics move" list of a rate request.
function fcFabricsUsing(M, yuid, d) {
  const out = [];
  for (const uid of Object.keys(M.fab)) {
    const f = fcFabricAt(M, +uid, d);
    if (!f || !Array.isArray(f.lines)) continue;
    if (f.lines.some((l) => +l.yarn === +yuid || (fcYarnRate(M, +l.yarn, d) || {}).base_uid === +yuid)) out.push(+uid);
  }
  return out;
}
// Quality tab (13 Nov 2026, Divyam). The gap of a head group's loom realisation to the same loom-days re-worked at the
// reference effective RPM: per loom-day (now − reference) and for the day (that × priced loom-days). − is a deficit, + a
// surplus. null when either side is missing: a gap is never shown as ₹0.
function fcRealGap(nowLd, refLd, pricedLd) {
  if (nowLd == null || refLd == null || !isFinite(nowLd) || !isFinite(refLd)) return null;
  const ld = nowLd - refLd;
  return {ld, tot: pricedLd > 0 ? ld * pricedLd : null};
}
// Total loom realisation for "Current vs reference" = looms ran × average realisation per loom. When fewer loom-days are
// priced than looms ran, the looms not priced are not guessed: the total is the priced looms' only (full false, says so).
function fcLoomTotal(looms, perLoom, pricedLd) {
  if (perLoom == null || !isFinite(perLoom) || !(looms > 0) || !(pricedLd > 0)) return null;
  const full = pricedLd >= looms;
  return {rs: (full ? looms : pricedLd) * perLoom, full, looms, priced: Math.min(pricedLd, looms)};
}

// ---- Round F (Divyam, 18 Nov 2026): target realisation per pick = Σ (each loom-day's target picks × its realisation per
// pick, As sold) ÷ Σ target picks. Target picks = its picks + the extra picks at target effective RPM (extra(r): costing
// picks, 0 for a loom already above target, null for a loom with no target). It is a mix effect only: each loom keeps its
// own quality's rate. A loom-day not priced, or with no target, is left out and counted in the coverage (share of the
// day's picks), never 0. rows: fcAnalyse rows of one day. → {pp (paise), tp, priced, all, coverage, n, gaps} or pp null.
function fcTargetReal(rows, extra) {
  let num = 0, tp = 0, priced = 0, all = 0, n = 0, gaps = 0, s = 0, af = 0;
  for (const r of rows || []) {
    if (!(r.picks > 0)) continue;
    all += r.picks;
    const e = extra(r);
    if (r.gap || r.real == null || e == null || !isFinite(e)) { gaps += 1; continue; }
    const t = r.picks + Math.max(0, e);
    // Round E2: every target pick is A grade (no B grade at target), so each loom-day's realisation at A grade's rate (before its B grade gives up any)
    num += (r.real + (r.bleg ? 0 : r.bgive || 0)) / r.picks * t; tp += t; priced += r.picks; n += 1; af += t * (1 - (typeof r.s === 'number' ? r.s : 0));
  }
  // Round A7: per target A-grade folded pick = num ÷ Σ (target picks × (1 − s)); realisation per woven pick carries (1 − s).
  // Round A10: each loom keeps its own quality's folding % (r.s), so shrinkage is still counted once; s = the priced target
  // picks' own figure (1 − af ÷ tp). af = the target A-grade folded picks.
  s = tp > 0 ? 1 - af / tp : 0;
  return {pp: af > 0 ? 100 * num / af : null, num, tp, af, s, priced, all, coverage: all > 0 ? priced / all : null, n, gaps};
}
// Target profit per pick = target realisation per pick − target folded cost per pick (no B grade, so no loom B grade
// charge). Paise; null when either is missing.
function fcTargetProfit(realPp, foldPp) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  return n(realPp) && n(foldPp) ? realPp - foldPp : null;
}
// Round A4 (Divyam, 24 Nov 2026): the target folded cost per pick on the loom cost basis. The day's loom cost total on the
// Round A3 method (L.total: OPEX + cut piece loss on the chosen basis; no B grade) less its cut piece loss, less the
// CFM saving (Target cost per pick step 1) and the pressure saving (step 2), plus the costs that grow with the extra metres
// (step 4); no B grade and no cut pieces (step 5); the loom cost otherwise stays (Round Y decision 4). Shared over the target
// A-grade folded picks = (P + E) × (1 − s), the target picks' own folding % (s_T, Round A10). Paise, or null.
// L: rows.lday[date]; t: {Sc, Sp, Add} (tcRun); P: the costing's production picks; E: the extra picks at target effective RPM.
function fcTargetFoldLc(L, t, P, E, s) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  if (!L || !n(L.total) || !t || !n(P) || !n(s)) return null;
  const cost = L.total - (n(L.cut) ? L.cut : 0) - (n(t.Sc) ? t.Sc : 0) - (n(t.Sp) ? t.Sp : 0) + (n(t.Add) ? t.Add : 0), den = (P + (n(E) ? E : 0)) * (1 - s);
  return den > 0 ? {pp: 100 * cost / den, cost, afold: den} : null;
}
// Round A1 (Divyam, 24 Nov 2026): the Target profit per pick in rupees for the day, on the target A-grade folded picks: every
// target pick taken as A grade, less the folding shortage (month to date) = (P + E) × (1 − s), the same picks the target
// folded cost is shared over. pp in paise; P = the costing's production picks, E = the extra picks at target effective RPM.
function fcTargetProfitRs(pp, P, E, s) {
  const n = (v) => typeof v === 'number' && isFinite(v);
  if (!n(pp) || !n(P) || !n(s)) return null;
  const a = (P + (n(E) ? E : 0)) * (1 - s);
  return a > 0 ? {rs: pp / 100 * a, afold: a} : null;
}

// ================================================================ Round J (18 Nov 2026): the Working, owner-only money lines
// Same shape as WKL in calc.js ({line, res, unit} from the figures a screen drew with, the line ending on its result and
// unit by construction: fwOut); kept here, standalone, because the realisation notice loads this file without calc.js.
// working.js merges the two. Money, so owner only (fxOn).
const fwN = (x, d = 0) => { if (!(typeof x === 'number' && isFinite(x))) return '—'; const s = Math.abs(x).toLocaleString('en-IN', {minimumFractionDigits: d, maximumFractionDigits: d}); return (x < 0 && /[1-9]/.test(s) ? '−' : '') + s; };
const fwR = (x) => !(typeof x === 'number' && isFinite(x)) ? '—' : (x < 0 && Math.round(Math.abs(x)) > 0 ? '−₹' : '₹') + Math.round(Math.abs(x)).toLocaleString('en-IN');
const fwP = (x) => !(typeof x === 'number' && isFinite(x)) ? '—' : x.toFixed(2);
// the Realisation tiles' amount: fcLk / fcLkU (Round C1: rupees under ₹1 lakh), defined at the end of this file
const fwOk = (x) => typeof x === 'number' && isFinite(x);
// Round E2 push 2: the B grade step of a loom-day's sale value (K2, K3): sale at A grade's rate − B grade below A rate, its
// B grade metres × (A grade's realisation a metre − its quality's folded cost a metre), when that is above 0. d.bm: its B grade
// metres valued (none, or a day with no costing: no step); d.bg: the rupees the engine took off (r.bgive). → {v, t}
const fwBg = (d, a) => {
  if (!d || !(d.bm > 0) || !fwOk(d.bg)) return {v: 0, t: ''};
  const at = `; at A grade's rate ${fwR(a)}`;
  if (!(d.bg > 0)) return {v: 0, t: `${at}; its ${fwN(d.bm, 1)} B grade m give up nothing (its folded cost ₹${(d.bfc ?? 0).toFixed(2)} a metre is at or above A grade's realisation ₹${(d.rpm ?? 0).toFixed(2)}: so it is worth A grade's realisation)`};
  return {v: d.bg, t: `${at} − B grade below A rate ${fwR(d.bg)} (${fwN(d.bm, 1)} B grade m × (A grade's realisation ₹${d.rpm.toFixed(2)} − its quality's folded cost ₹${d.bfc.toFixed(2)} a metre${d.src === 'last' ? ', last month\'s figure' : d.src === 'floor' ? ', the floor\'s month to date' : ''}))`};
};
const fwOut = (pre, res, unit, v, sep = ' = ') => ({line: pre + sep + (unit ? `${res} ${unit}` : res), res, unit: unit || '', v});
const WKLF = {
  B2r: (d) => { if (!d || !(d.picks > 0) || !fwOk(d.real)) return null; const v = 100 * d.real / d.picks;
    return fwOut(`${fwR(d.real)} realisation ÷ ${fwN(d.picks)} A-grade folded picks × 100`, fwP(v), 'paise per folded pick', v); },
  B5r: (d) => { if (!d || !(d.tp > 0)) return null; const k = 1 - (fwOk(d.s) ? d.s : 0), v = 100 * d.num / (d.tp * k);   // Round A7: ÷ target A-grade folded picks
    return fwOut(`now ${fwP(d.now)} paise per folded pick. Each loom-day's target picks × its own realisation per woven pick (after the folding shortage), added up = ${fwR(d.num)}; ÷ (${fwN(d.tp)} target picks × (1 − ${(100 * (1 - k)).toFixed(1)}% folding shortage) = ${fwN(d.tp * k)} target A-grade folded picks) × 100`, fwP(v), 'paise', v); },
  B5p: (d) => { if (!d || !fwOk(d.tr) || !fwOk(d.s) || !fwOk(d.total)) return null; const num = d.total - d.cut - d.Sc - d.Sp + d.Add, den = (d.P + d.E) * (1 - d.s); if (!(den > 0)) return null; const tf = 100 * num / den, v = d.tr - tf;
    return fwOut(`target folded cost = (the day's loom cost ${fwR(d.total)} − cut piece loss ${fwR(d.cut)} − CFM saving ${fwR(d.Sc)} − pressure saving ${fwR(d.Sp)} + added costs ${fwR(d.Add)}) ÷ (${fwN(d.P + d.E)} target picks × (1 − ${(d.s * 100).toFixed(1)}% folding shortage)) × 100 = ${fwP(tf)} paise; target realisation ${fwP(d.tr)} − ${fwP(tf)}`, fwP(v), 'paise', v); },
  B5s: (d) => { if (!d || !fwOk(d.pp) || !fwOk(d.s)) return null; const T = fcTargetProfitRs(d.pp, d.P, d.E, d.s); if (!T) return null;
    return fwOut(`${fwP(d.pp)} paise × (${fwN(d.P + (d.E || 0))} target picks × (1 − ${(d.s * 100).toFixed(1)}% folding shortage) = ${fwN(T.afold)} A-grade folded picks) ÷ 100`, fwR(T.rs), 'in the day', T.rs); },
  // Round E2: net B grade left the break-even (B grade is valued in sale value)
  B7: (d) => { if (!d || !fwOk(d.cost) || !(d.looms > 0)) return null; const v = d.cost / d.looms;
    return fwOut(`operating expenses and cut piece loss ${fwR(d.cost)} ÷ ${d.looms} loom${d.looms === 1 ? '' : 's'} running`, fwR(v), 'a loom', v); },
  RLF: (d) => { if (!d) return null; const r = fcRealLessFold(d.real, d.fold); if (!r) return null;
    const sg = (x) => (x < 0 && /[1-9]/.test(Math.abs(x).toFixed(2)) ? '−' : '') + Math.abs(x).toFixed(2);   // Round A7: the folded basis, and the target diamond
    const tg = fwOk(d.tgt) ? `; target folded cost ${fwP(d.tgt)} paise (the diamond)${fwOk(d.treal) ? `, so at target ${fwP(d.treal)} realisation per target A-grade folded pick − ${fwP(d.tgt)} = ${sg(d.treal - d.tgt)} paise` : ''}` : '';
    return fwOut(`${d.hg}: realisation ${fwP(d.real)} paise per folded pick − folded cost ${fwP(d.fold)} paise per pick, both ÷ the same ${d.A > 0 ? fwN(d.A) + ' ' : ''}A-grade folded picks${tg}; profit per folded pick`, sg(r.diff), 'paise', r.diff); },
  FQ: (d) => { if (!d || !fwOk(d.cost) || !fwOk(d.s)) return null; const A = d.picks * (1 - d.s) - d.B - d.C; if (!(A > 0)) return null; const v = 100 * d.cost / A;
    return fwOut(`${d.hg}: loom cost ${fwR(d.cost)} ÷ (${fwN(d.picks)} picks × (1 − ${(d.s * 100).toFixed(1)}% folding shortage) − ${fwN(d.B)} B grade picks − ${fwN(d.C)} cut piece picks = ${fwN(A)} A-grade folded picks) × 100`, fwP(v), 'paise', v); },
  FQT: (d) => { if (!d || !fwOk(d.lc) || !fwOk(d.s)) return null; const c = d.lc - d.cut - d.cfm - d.press + d.add, A = (d.picks + d.E) * (1 - d.s); if (!(A > 0)) return null; const v = 100 * c / A;
    return fwOut(`${d.hg}: (loom cost ${fwR(d.lc)} − its cut piece share ${fwR(d.cut)} − CFM saving ${fwR(d.cfm)} − its share of the pressure saving ${fwR(d.press)} + added costs ${fwR(d.add)} = ${fwR(c)}) ÷ ((${fwN(d.picks)} picks + ${fwN(d.E)} extra picks) × (1 − ${(d.s * 100).toFixed(1)}% folding shortage) = ${fwN(A)} target A-grade folded picks) × 100`, fwP(v), 'paise', v); },
  C2: (d) => { if (!d || !fwOk(d.ld)) return null; const n = d.full ? d.looms : d.priced, v = n * d.ld;
    return fwOut(`${d.hg}: ${n} loom${n === 1 ? '' : 's'}${d.full ? ' that ran' : ' priced (of ' + d.looms + ' that ran)'} × ${fwR(d.ld)} realisation per loom-day`, fwR(v), 'in the day', v); },
  C3: (d) => { if (!d || !(d.conv > 0) || !fwOk(d.real)) return null; const v = (d.real - d.conv) / d.conv;
    return fwOut(`${d.hg}: (realisation ${fwR(d.real)} − loom cost ${fwR(d.conv)}) ÷ ${fwR(d.conv)} × 100`, `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(0)}%`, '', v); },
  C5: (d) => { if (!d || !fwOk(d.now) || !fwOk(d.ref) || !(d.A > 0) || !(d.rA > 0)) return null; const now = 100 * d.cost / d.A, ref = 100 * d.rcost / d.rA, v = (now - ref) / Math.abs(ref) * 100;
    return fwOut(`${d.hg}: now ${fwR(d.cost)} ÷ ${fwN(d.A)} A-grade folded picks × 100 = ${fwP(now)} paise; at the ${d.name} effective RPM ${fwR(d.rcost)} ÷ ${fwN(d.rA)} × 100 = ${fwP(ref)} paise; (${fwP(now)} − ${fwP(ref)}) ÷ ${fwP(ref)} × 100`, `${Math.abs(v) < LIM('gap_none_pct') ? '±' : v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`, '', v); },
  C4: (d) => { if (!d || !fwOk(d.now) || !fwOk(d.at)) return null; const v = d.now - d.at;
    return fwOut(`${d.hg}: realisation now ${fwR(d.now)} − the same loom-days at the ${d.ref} effective RPM ${fwR(d.at)}`, Math.abs(v) < 0.5 ? '±₹0' : (v > 0 ? '+' : '') + fwR(v), 'in the day', v); },
  F2m: (d) => { if (!d || !fwOk(d.pp) || !fwOk(d.picks)) return null; const v = d.picks * d.pp / 100;
    return fwOut(`Loom ${d.loom}${d.q || ''}, realisation lost: ${fwN(d.picks)} picks short × ${fwP(d.pp)} paise of realisation per pick`, fwR(v), 'in the day', v); },
  F3r: (d) => { if (!d || !d.rows.length) return null; const v = d.rows.reduce((a, r) => a + r.after, 0);
    return fwOut(`now ${fwR(d.now)}. Each priced loom at its reference effective RPM: reference × (run + stopped) minutes × panels ÷ 39.37 × its own realisation per pick, added up over ${d.rows.length} loom${d.rows.length === 1 ? '' : 's'}`, fwR(v), 'in the day', v); },
  F3p: (d) => { if (!d || !(d.picks > 0)) return null; const v = 100 * d.after / d.picks;   // Round A7: picks = the picks after the work × (1 − s), every pick A grade
    return fwOut(`${fwR(d.after)} ÷ ${fwN(d.picks)} A-grade folded picks after the work (every pick A grade, after the folding shortage) × 100`, fwP(v), 'paise per folded pick', v); },
  H2: (d) => { if (!d || !fwOk(d.pp)) return null; const p = d.off * d.rpm * d.pf / 39.37, v = p * d.pp / 100;
    return fwOut(`Loom ${d.loom}${d.q || ''}: ${fwN(d.off)} minutes powered down × ${fwN(d.rpm)} RPM${d.pf === 2 ? ' × 2 panels' : ''} ÷ 39.37 = ${fwN(p)} picks; × ${fwP(d.pp)} paise of realisation per pick`, fwR(v), 'in the day', v); },
  I3: (d) => { if (!d || !d.days.length) return null; const T = d.days.filter((x) => fwOk(x.warp_min) && x.warp_min >= 0 && fwOk(x.realPp));
    if (!T.length) return null; const terms = T.map((x) => ({p: x.warp_min * x.rpm * (x.pf || 1) / 39.37, pp: x.realPp, m: x.warp_min, rpm: x.rpm})), v = terms.reduce((a, t) => a + t.p * t.pp / 100, 0);
    return fwOut(`Beam ${d.beam}, day by day: minutes stopped for warp breaks × RPM ÷ 39.37 × that day's realisation per pick: ${terms.slice(0, 3).map((t) => `${fwN(t.m, 1)} × ${fwN(t.rpm)} ÷ 39.37 × ${fwP(t.pp)} paise`).join(' + ')}${terms.length > 3 ? ` + ${terms.length - 3} more` : ''}`, fwR(v), 'over the beam', v); },
  J16: (d) => { if (!d || !(d.metres > 0) || !fwOk(d.closing)) return null; const r = d.sale / d.metres, v = d.closing * r;
    return fwOut(`the month's sale value ${fwR(d.sale)} ÷ ${fwN(d.metres)} m woven = ₹${r.toFixed(2)} a metre; × ${fwN(d.closing)} m closing stock`, fwR(v), '', v); },
  J22: (d) => { if (!d || !fwOk(d.real) || !fwOk(d.cost) || !(d.picks > 0)) return null; const a = 100 * d.real / d.picks, b = 100 * d.cost / d.picks, v = a - b;   // Round A7: the three folded lines
    return fwOut(`${d.date}, each ÷ ${fwN(d.picks)} A-grade folded picks × 100: realisation ${fwR(d.real)} = ${fwP(a)} paise; cost (loom cost and the loom cost not recovered) ${fwR(d.cost)} = ${fwP(b)} paise; profit = ${fwP(a)} − ${fwP(b)}`,
      (v < 0 && /[1-9]/.test(Math.abs(v).toFixed(2)) ? '−' : '') + Math.abs(v).toFixed(2), 'paise per folded pick', v); },
  K1: (d) => { if (!d || !(d.ppi > 0)) return null; const v = d.picks / d.ppi; return fwOut(`Loom ${d.loom}${d.q || ''} on ${d.date}: ${fwN(d.picks)} picks ÷ ${fwN(d.ppi, 1)} picks per inch (PPI)`, fwN(v, 1), 'm', v); },
  // Round A7: sale value and realisation are on folded metres (woven × (1 − s))
  K2: (d) => { if (!d || d.rfd || !fwOk(d.price)) return null; const pm = d.price * (1 - d.vat), a = d.metres * (1 - (d.s || 0)) * pm, B = fwBg(d, a), v = a - B.v;
    return fwOut(`Loom ${d.loom}${d.q || ''}, greige: ₹${d.price.toFixed(2)} × (1 − ${(d.vat * 100).toFixed(1)}% VATAV) = ₹${pm.toFixed(2)} a metre; × ${fwN(d.metres, 1)} m woven × (1 − ${(100 * (d.s || 0)).toFixed(1)}% folding shortage) = ${fwN(d.metres * (1 - (d.s || 0)), 1)} folded m${B.t}`, fwR(v), '', v); },
  K3: (d) => { if (!d || !d.rfd || !fwOk(d.price) || !fwOk(d.g)) return null; const rm = d.price * (1 - d.vat - d.brok) - d.proc * d.g - d.trans, pm = rm / d.g, a = d.metres * (1 - (d.s || 0)) * pm, B = fwBg(d, a), v = a - B.v;
    return fwOut(`Loom ${d.loom}${d.q || ''}, RFD: g = ${d.g.toFixed(4)}; ₹${d.price.toFixed(2)} × (1 − ${(d.vat * 100).toFixed(1)}% − ${(d.brok * 100).toFixed(1)}%) − ₹${d.proc.toFixed(2)} × ${d.g.toFixed(4)} − ₹${d.trans.toFixed(2)} = ₹${rm.toFixed(2)} an RFD metre; ÷ ${d.g.toFixed(4)} = ₹${pm.toFixed(2)} a greige metre; × ${fwN(d.metres, 1)} m woven × (1 − ${(100 * (d.s || 0)).toFixed(1)}% folding shortage) = ${fwN(d.metres * (1 - (d.s || 0)), 1)} folded m${B.t}`, fwR(v), '', v); },
  K4: (d) => { if (!d || !d.yarns.length) return null; const v = d.yarns.reduce((a, y) => a + y.gpm / 1000 * y.rate, 0);
    return fwOut(`${d.hg}: ${d.yarns.map((y) => `${y.side} ${fwN(y.gpm, 2)} g ÷ 1,000 × ₹${fwN(y.rate)} a kg`).join(' + ')}`, '₹' + v.toFixed(2), 'a metre', v); },
  K5: (d) => { if (!d || !fwOk(d.sale) || !fwOk(d.yarn)) return null; const fm = d.metres * (1 - (d.s || 0)), v = d.sale - d.yarn * fm;
    return fwOut(`Loom ${d.loom}${d.q || ''}: ${d.afold > 0 ? `${fwP(100 * v / d.afold)} paise per folded pick (the rupees below ÷ ${fwN(d.afold)} A-grade folded picks × 100)` : 'per folded pick: its day has no costing yet'}. Sale value ${fwR(d.sale)}${d.bg > 0 ? ` (after B grade below A rate ${fwR(d.bg)})` : ''} − standard yarn ₹${d.yarn.toFixed(2)} a metre × ${fwN(fm, 1)} folded m`, fwR(v), '', v); },
  K6L: (d) => { if (!d || !fwOk(d.real) || !fwOk(d.lcost)) return null; const v = d.real - d.lcost, sh = d.share < 1 - 1e-9;   // Round E2: no B grade on the cost side
    const comp = d.nocomp ? 'the compressor could not be split by air that day (no reading, more than the POWER line, or no loom with a CFM reading), so all of POWER is in the per pick part' : `compressor ${fwR(d.comp)} ÷ ${fwN(d.air)} ft³ × the loom's ${fwN(d.lair)} ft³${sh ? ` × ${fwN(d.picks)} of its ${fwN(d.lpicks)} picks that day` : ''} = ${fwR(d.cpart)}`;
    return fwOut(`Loom ${d.loom}${d.q || ''}: realisation ${fwR(d.real)} − its loom cost ${fwR(d.lcost)} (other heads ${fwR(d.other)} ÷ ${d.n} loom${d.n === 1 ? '' : 's'} running = ${fwR(d.per)}${sh ? ` × ${fwN(d.picks)} of the loom's ${fwN(d.lpicks)} picks that day` : ''}; ${comp}; per pick ${fwR(d.pick)} ÷ ${fwN(d.P)} picks = ${fwP(100 * d.pp)} paise × ${fwN(d.picks)} picks = ${fwR(d.ppart)})`, fwR(v), '', v); },
  K7L: (d) => { if (!d || !fwOk(d.v) || !(d.ld > 0)) return null;
    return fwOut(`Profit (loom cost basis): ${d.unrec > 0 ? `the priced loom-days' ${fwR(d.v + d.unrec)} − ${fwR(d.unrec)} loom cost not recovered (${d.uld} loom-day${d.uld === 1 ? '' : 's'} not priced) = ${fwR(d.v)}` : fwR(d.v)}${d.picks > 0 ? `; ÷ ${fwN(d.picks)} A-grade folded picks × 100 = ${fwP(100 * d.v / d.picks)} paise per folded pick` : ''}; ÷ ${fwN(d.ld)} loom-days running = ${fwR(d.v / d.ld)} a loom a day${fcLkBig(d.v) ? `; on the tile in lakh, ${fwR(d.v)} ÷ 1,00,000` : ''}`, fcLk(d.v), fcLkU(d.v), d.v); },
  K7U: (d) => { if (!d || !fwOk(d.unrec) || !(d.uld > 0)) return null;
    return fwOut(`${d.date}, loom cost of the running loom-days not priced (each: other heads ${fwR(d.per)} a loom + its air and its picks): ${d.items.slice(0, 3).map((x) => `loom ${x.loom}${x.q || ''}, ${x.why}: ${fwR(x.rs)}`).join(' + ')}${d.items.length > 3 ? ` + ${d.items.length - 3} more` : ''}`, fwR(d.unrec), 'not recovered', d.unrec); },
  K7: (d) => { if (!d || !fwOk(d.v) || !(d.ld > 0)) return null;
    return fwOut(`${d.what}: ${fwR(d.v)} over ${fwN(d.ld)} ${d.costed ? 'costed' : 'priced'} loom-days${d.picks > 0 ? `; ÷ ${fwN(d.picks)} A-grade folded picks × 100 = ${fwP(100 * d.v / d.picks)} paise per folded pick` : ''}; ÷ ${fwN(d.ld)} loom-days = ${fwR(d.v / d.ld)} a loom a day${fcLkBig(d.v) ? `; on the tile in lakh, ${fwR(d.v)} ÷ 1,00,000` : ''}`, fcLk(d.v), fcLkU(d.v), d.v); },
  K7S: (d) => { if (!d || !fwOk(d.v) || !(d.m > 0)) return null;
    return fwOut(`Sale value ${fwR(d.v)} over ${fwN(d.ld)} priced loom-days; ÷ ${fwN(d.m)} m priced = ₹${(d.v / d.m).toFixed(2)} a metre on average${fcLkBig(d.v) ? `; on the tile in lakh, ${fwR(d.v)} ÷ 1,00,000` : ''}`, fcLk(d.v), fcLkU(d.v), d.v); },
  K8: (d) => { if (!d || !(d.picks > 0)) return null; const v = d.priced / d.picks;
    return fwOut(`${fwN(d.priced / 1e5, 2)} lakh priced picks ÷ ${fwN(d.picks / 1e5, 2)} lakh picks × 100`, (v * 100).toFixed(0) + '%', '', v); },
  K9: (d) => { if (!d || !fwOk(d.sale) || !(d.picks > 0)) return null; const u = d.unrec || 0, v = d.sale - d.yarn - d.conv - d.bgrade - u, pp = (x) => fwP(100 * x / d.picks), r = 100 * v / d.picks;
    return fwOut(`Loom cost basis, in rupees: sale at A grade's rate ${fwR(d.sale)} − standard yarn ${fwR(d.yarn)} = realisation at A grade's rate ${fwR(d.sale - d.yarn)}; − loom cost ${fwR(d.conv)} − B grade below A rate ${fwR(d.bgrade)} − loom cost not recovered ${fwR(u)} = ${fwR(v)} of profit. Per folded pick, each ÷ ${fwN(d.picks)} A-grade folded picks × 100: sale ${pp(d.sale)} − standard yarn ${pp(d.yarn)} = realisation ${pp(d.sale - d.yarn)}; − loom cost ${pp(d.conv)} − B grade below A rate ${pp(d.bgrade)} − loom cost not recovered ${pp(u)}`,
      (r < 0 && /[1-9]/.test(Math.abs(r).toFixed(2)) ? '−' : '') + Math.abs(r).toFixed(2), 'paise of profit per folded pick', r); },
  K10L: (d) => { if (!d || !fwOk(d.charged) || !fwOk(d.plant) || !(d.days > 0)) return null; const v = d.charged - d.plant;
    return fwOut(`both widths, over the ${d.days} costed day${d.days === 1 ? '' : 's'} with loom data: charged to the looms ${fwR(d.charged)} (each loom's loom cost) − the plant's operating expenses and cut piece loss ${fwR(d.plant)}`, fwR(Math.abs(v) < 0.5 ? 0 : v), '', v); },
  K11: (d) => { if (!d || !fwOk(d.v) || !(d.n > 0)) return null; const v = d.v / d.n;
    return d.pp ? fwOut(`${d.name}: ${d.what}, realisation × 100 = ${fwN(d.v, 0)} paise ÷ ${fwN(d.n)} picks`, fwP(v), 'paise', v)
      : fwOut(`${d.name}: ${d.what} ${fwR(d.v)} ÷ ${fwN(d.n)} loom-days`, fwR(v), 'a loom per day', v); },
  // Round V2: a quality's realisation per loom (item 1) and the cost beside realisation, realisation − cost = profit (item 4b)
  RPL: (d) => { if (!d || !fwOk(d.real) || !(d.n > 0)) return null; const v = d.real / d.n;
    return fwOut(`${d.hg}: realisation ${fwR(d.real)} ÷ ${fwN(d.n)} priced ${d.multi ? 'loom-days' : `loom${d.n === 1 ? '' : 's'}`}${d.looms > d.n ? ` (${d.looms} looms ran it; the rest are not priced, left out)` : ''}`, fwR(v), d.multi ? 'a loom per day' : 'a loom', v); },
  K15: (d) => { if (!d || !fwOk(d.real) || !fwOk(d.cost)) return null; const v = d.real - d.cost;
    return d.pp ? fwOut(`${d.name}, ${d.date}: realisation ${fwP(d.real)} − folded cost ${fwP(d.cost)} paise per folded pick, on the ${d.n} loom-day${d.n === 1 ? '' : 's'} with a loom cost`, fwP(v), 'paise of profit per folded pick', v)
      : fwOut(`${d.name}, ${d.date}: realisation ${fwR(d.real)} − loom cost ${fwR(d.cost)} a loom per day, on the ${d.n} loom-day${d.n === 1 ? '' : 's'} with a loom cost`, fwR(v), 'of profit a loom per day', v); },
  K12: (d) => { if (!d || !fwOk(d.pp) || !(d.picks > 0)) return null; const v = d.picks * d.pp / 100;
    return fwOut(`Loom ${d.loom}${d.q || ''}: ${fwN(d.picks)} lost picks × ${fwP(d.pp)} paise of realisation per pick`, fwR(v), 'a day', v); },   // K chain R2: d.q, the quality in brackets
  // MB4: what a loom-day earns (the first quality or loom of the card), the price a quality needs, and the month at this pace
  K16: (d) => { if (!d || !(d.ld > 0) || !fwOk(d.real)) return null; const e = d.real - d.stop, v = e / d.ld;
    const ld = fwN(d.ld, d.ld % 1 ? 1 : 0);   // a loom's day cut to one shift is half a loom-day
    return fwOut(`${d.name}, ${ld} loom-day${d.ld === 1 ? '' : 's'}: realisation ${fwR(d.real)} − the costs that stop when the loom stops ${fwR(d.stop)} = ${fwR(e)}; less ${fwR(d.fix)}, its share of what runs either way, = profit (loom cost) ${fwR(e - d.fix)}. Earns: ${fwR(e)} ÷ ${ld}`, fwR(v), 'a loom a day', v); },
  K17: (d) => { if (!d || !(d.units > 0) || !fwOk(d.prof)) return null; const m = (x) => (x < 0 ? '−₹' : '₹') + Math.abs(x).toFixed(2), br = (x) => x < 0 ? `(${m(x)})` : m(x), p = d.prof / d.units, e = d.earns / d.units, v = d.avg - p, a = Math.abs(d.avg - d.now) > 0.005;
    return fwOut(`${d.name}, over ${fwN(d.ld)} loom-days: ₹1 more on the price${d.vat ? ` (${(100 * d.vat).toFixed(1).replace(/\.0$/, '')}% vatav off it)` : ''} brings ${fwR(d.units)} of sale value. Profit ${fwR(d.prof)} ÷ that = ${m(p)} a metre; it earns ${fwR(d.earns)} ÷ that = ${m(e)} a metre. ${a ? `These days were valued at ${m(d.avg)} on average; the price now is ${m(d.now)}` : `Price now ${m(d.now)}`}. Never below: ${m(d.avg)} − ${br(e)} = ${m(d.avg - e)}. To break even: ${m(d.avg)} − ${br(p)}`, m(v), 'a metre, billed', v); },
  K18: (d) => { if (!d || !fwOk(d.so)) return null; const v = d.so + (fwOk(d.avg) ? d.avg * d.left : 0);
    return fwOut(`${d.what}: ${fwR(d.so)} over the month's ${d.n} day${d.n === 1 ? '' : 's'} so far${d.left && fwOk(d.avg) ? ` + ${fwR(d.avg)} a day over the last ${d.days} plant days × ${d.left} day${d.left === 1 ? '' : 's'} left` : ', and no day left'}${fcLkBig(v) ? ` = ${fwR(v)}; on the card in lakh, ${fwR(v)} ÷ 1,00,000` : ''}`, fcLk(v), fcLkU(v), v); },
  K19: (d) => { if (!d || !fwOk(d.d) || !fwOk(d.pp)) return null; const v = d.d * d.pp / 100;   // MB5
    return fwOut(`Loom ${d.loom} on ${d.q}: ${d.d < 0 ? '−' : '+'}${fwN(Math.abs(d.d))} picks a day × ${fwP(d.pp)} paise of realisation per pick`, (v > 0 ? '+' : '') + fwR(v), 'a day', v); },
  K13: (d) => { if (!d || !(d.picks > 0)) return null; const v = 100 * d.real / d.picks;
    return fwOut(`${d.date}: realisation ${fwR(d.real)} ÷ ${fwN(d.picks)} A-grade folded picks × 100`, fwP(v), 'paise per folded pick', v); },
  K14: (d) => { if (!d || !fwOk(d.now) || !fwOk(d.tgt)) return null; const v = d.now - d.tgt;
    return fwOut(`${d.hg}: now ${fwR(d.real)} ÷ ${d.ld} priced loom-days = ${fwR(d.now)}; target ${fwR(d.tgt)} (each loom-day at ${fwN(LIM('erpm_target_pct'))}% of the target RPM, averaged); now − target, ${fwR(d.now)} − ${fwR(d.tgt)}`, fwR(v), 'a loom per day', v); },
};

// Round C1 (Divyam, 28 Nov 2026, audit #7): an amount on the Realisation tiles. From ₹1 lakh up: ₹ lakh to 2 decimals
// ("₹1.25", unit "lakh"); under it: whole rupees with Indian grouping ("−₹321", no unit), so a small loss never reads
// "−₹0.00 lakh". A figure that shows as zero has no minus sign. No figure: "—".
const fcLkBig = (x) => Math.abs(x) >= 99999.5;
function fcLk(x) {
  if (x == null || typeof x !== 'number' || !isFinite(x)) return '—';
  const t = fcLkBig(x) ? (Math.abs(x) / 1e5).toFixed(2) : Math.round(Math.abs(x)).toLocaleString('en-IN');
  return (x < 0 && /[1-9]/.test(t) ? '−₹' : '₹') + t;
}
const fcLkU = (x) => typeof x === 'number' && isFinite(x) && fcLkBig(x) ? 'lakh' : '';

// Round C1 (Divyam, 28 Nov 2026, audit #2): the pie colours a quality by its own fixed slot, not by its rank on the ring, so
// it keeps its colour across Current · Best · Target and from day to day in a month. items: [{key, real}], each quality's
// realisation ₹ over the whole month (the month of the date chip's day). Slot 0 = the highest; a quality with no figure or
// ₹0 or less comes after every one with a figure; ties go by name. Returns a Map key → slot.
function fcPieSlots(items) {
  const n = (v) => typeof v === 'number' && isFinite(v) && v > 0;
  const L = items.slice().sort((a, b) => (n(b.real) - n(a.real)) || (n(a.real) && n(b.real) ? b.real - a.real : 0) || String(a.key).localeCompare(String(b.key)));
  return new Map(L.map((x, i) => [x.key, i]));
}

// Round C2b (Divyam, 28 Nov 2026; audit #19): a quality's profit in rupees for the day, so volume counts: its profit per folded
// pick × its A-grade folded picks (of the loom-days with a loom cost profit, fcSum's afold_lc), ÷ 100 (paise to rupees). On
// fcSum's own figures that is its loom-days' profit less any loom cost not recovered in the group (none inside a quality). A
// group with no profit per folded pick, or no A-grade folded picks, is a gap (null), never ₹0.
function fcProfitRs(g) {
  return g && typeof g.profit_fp === 'number' && isFinite(g.profit_fp) && g.afold_lc > 0 ? g.profit_fp * g.afold_lc / 100 : null;
}

// ---- Round V2 (Divyam, 30 Nov 2026; plan claude/2026-11-30_overnight-v-rounds-plan.md, items 1 and 4)
// Item 1: a quality's looms and its realisation per loom. rows: the analysis rows of one quality (head group × width) over a
// day or a period. looms = the distinct looms that ran it (priced or not; a loom split across two qualities is in each
// quality's rows, so it counts in each); ld = their loom-days; pld = the priced loom-days. per = realisation ₹ ÷ the priced
// loom-days: on one day that is ÷ the priced looms ("Realisation per loom"); over several days "Realisation per loom per
// day". A loom that ran but is not priced is never counted as ₹0: it is left out of the divisor and named (looms − plooms).
function fcPerLoom(rows) {
  const L = new Set(), PL = new Set(), LD = new Set(), PLD = new Set(), days = new Set(); let real = 0;
  for (const r of rows || []) {
    const k = r.date + '|' + r.loom; L.add(String(r.loom)); LD.add(k); days.add(r.date);
    if (!r.gap && typeof r.real === 'number' && isFinite(r.real)) { real += r.real; PL.add(String(r.loom)); PLD.add(k); }
  }
  return {looms: L.size, plooms: PL.size, ld: LD.size, pld: PLD.size, days: days.size, multi: days.size > 1, real: PLD.size ? real : null, per: PLD.size ? real / PLD.size : null};
}
// Item 4b: the cost beside a realisation figure, on the same loom-days, so realisation − cost = the profit already shown.
// rows: the analysis rows of one loom or one head group (any period, as run or re-worked at a reference: fcScaleRow keeps the
// loom cost and scales the realisation). k 'real': ₹ per loom per day over the loom-days with a loom cost profit (lc_ld):
// real = their realisation, cost = their loom cost (+ the legacy B grade charge on a pre-E2 run), profit = their loom cost
// profit (fcSum's profit_lc_ld for a loom or a head group, which never carries the loom cost not recovered). k 'pp': paise per
// A-grade folded pick on the same loom-days (fcSum's real_fp_lc, cost_fp, profit_fp). n = those loom-days, of = the priced
// loom-days (n < of: some priced loom-days have no loom cost yet, named). out = the realisation ₹ of the priced rows with no
// loom cost (a loom-day on two qualities can be part costed), left out of real here, so part = out > 0 is named on screen.
// No loom cost = a gap (null), never ₹0.
function fcCostBeside(rows, k) {
  const t = fcSum(rows || [], false); let out = 0;
  for (const r of rows || []) if (!r.gap && r.profit_lc == null && typeof r.real === 'number' && isFinite(r.real)) out += r.real;
  const gap = {real: null, cost: null, profit: null, n: 0, of: t.priced_ld, out, part: false};
  if (k === 'pp') return t.fl_ld && typeof t.cost_fp === 'number' ? {real: t.real_fp_lc, cost: t.cost_fp, profit: t.profit_fp, n: t.fl_ld, of: t.fp_ld, out, part: out > 0} : gap;
  const ld = new Set(); let real = 0, cost = 0, prof = 0;
  for (const r of rows || []) if (!r.gap && r.profit_lc != null) { ld.add(r.date + '|' + r.loom); real += r.real; cost += r.lcost + (r.bleg ? r.bcharge || 0 : 0); prof += r.profit_lc; }
  const n = fcLds(rows)(ld);
  return ld.size ? {real: real / n, cost: cost / n, profit: prof / n, n, of: t.priced_ld, out, part: out > 0} : gap;
}
// Item 4a: one loom's (or one head group's) figure day by day, with the whole plant's figure that day and the cost beside it.
// rows: the period's analysis rows (as run, or re-worked at a reference); dates: the period's days in order; keyOf(r) names
// a row's loom or head group; key: the one picked; k: 'lc' profit (loom cost) per loom per day, 'real' realisation per loom
// per day, 'pp' realisation per A-grade folded pick. pick: the rows counted for the picked one (the head group filter, else
// every row). The plant's figure is fcSum over every row of the day with the loom cost not recovered (as the By loom card's
// plant line). A day with no figure is null (a gap in the line), never 0. cost: fcCostBeside's cost ('real' and 'pp' only).
// numbers review (Round V2, main run 1; the Trend card's rule, Round C2a): on a day with a loom cost the line is the
// realisation of the loom-days with a loom cost (fcCostBeside's real), so line − cost = the profit (loom cost) exactly; a day
// priced but not costed keeps the realisation of every priced loom-day and has no cost point. part[i] = 1 when that day has
// priced realisation with no loom cost, left out of its line point (named on screen).
function fcOverTime(rows, dates, keyOf, key, k, pick) {
  const by = new Map();
  for (const r of rows || []) { if (!by.has(r.date)) by.set(r.date, []); by.get(r.date).push(r); }
  const fig = (t) => k === 'lc' ? (t.lc_ld ? t.profit_lc_ld : null) : k === 'pp' ? t.real_fp : (t.priced_ld ? t.real_ld : null);
  const v = [], cost = [], plant = [], ld = [], part = [];
  const num = (x) => typeof x === 'number' && isFinite(x);
  for (const d of dates) {
    const all = by.get(d) || [], mine = all.filter((r) => String(keyOf(r)) === String(key) && (!pick || pick(r)));
    const t = fcSum(mine, false), cb = k === 'lc' || !mine.length ? null : fcCostBeside(mine, k), c = cb ? cb.cost : null;
    const f = !mine.length ? null : num(c) ? cb.real : fig(t);
    v.push(num(f) ? f : null); cost.push(num(c) ? c : null); part.push(num(c) && cb.part ? 1 : 0);
    const p = all.length ? fig(fcSum(all, true)) : null; plant.push(typeof p === 'number' && isFinite(p) ? p : null); ld.push(new Set(mine.map((r) => r.date + '|' + r.loom)).size);
  }
  return {dates: dates.slice(), v, cost, plant, ld, part, n: v.filter((x) => x != null).length};
}

// ---------------------------------------------------------------- Round F-2 (6 Dec 2026): Head-group links without waiting on the sync
// The list of head groups to link, built from the loom data the page holds (D.loomdays) joined to the latest suggestions
// snapshot the sync saved (fm_link_suggestions). Divyam 6 Dec: a head group that starts on the looms is listed at once,
// not after the next sync. A snapshot row keeps its own figures (its loom-days, picks and dates come from every loom-day the
// sync has copied, beyond the 60 days the page holds) and its code matches; a head group in the loom data and not in the
// snapshot is listed from the page's loom-days with no code matches yet (`fresh: true`). Never Unassigned; 190 and 280 cm
// only, keyed by the Style-map name (hg0, else hg) as the sync's head_groups() does.
function fcLinkRows(loomdays, snap, M) {
  const out = (snap || []).map((r) => Object.assign({}, r));
  const have = new Set(out.map((r) => r.style + '|' + String(r.width)));
  const acc = new Map();
  for (const x of loomdays || []) {
    const root = String(x.hg0 || x.hg || ''), w = String(x.width || '');
    if (!root || root === 'Unassigned' || (w !== '190' && w !== '280')) continue;
    const k = FC_HG + root + '|' + w;
    if (have.has(k)) continue;
    let a = acc.get(k);
    if (!a) { a = {style: FC_HG + root, hg: root, name: x.hg || root, width: w, loomdays: 0, fpicks: 0, first: x.date, last: x.date, styles: new Set(), codes: [], greige: [], rfd: [], pick_greige: null, pick_rfd: null, why: [], fresh: true}; acc.set(k, a); }
    a.loomdays += 1; a.fpicks += +x.fpicks > 0 ? +x.fpicks : 0;
    if (x.date < a.first) a.first = x.date;
    if (x.date >= a.last) { a.last = x.date; a.name = x.hg || root; }
    for (const s of x.styles || []) if (s) a.styles.add(s);
  }
  const fresh = [...acc.values()].map((a) => Object.assign(a, {styles: [...a.styles].sort()}))
    .sort((a, b) => b.fpicks - a.fpicks || a.style.localeCompare(b.style) || a.width.localeCompare(b.width));
  const all = fresh.concat(out);   // new head groups first: they are the ones waiting for a link
  // Round LNK: with the masters (M), each row also counts the page's loom-days of it that are valued through their names'
  // direct links (r.direct of r.pagedays); r.direct_all: every one of them is, so the row is not counted as unlinked
  if (M && fcHasNm(M)) {
    const n = new Map();
    for (const x of loomdays || []) {
      const root = String(x.hg0 || x.hg || ''), w = String(x.width || '');
      if (!root || root === 'Unassigned') continue;
      const k = FC_HG + root + '|' + w, c = n.get(k) || n.set(k, {all: 0, direct: 0}).get(k);
      c.all += 1; if (fcDayDirect(M, x, x.date)) c.direct += 1;
    }
    for (const r of all) { const c = n.get(r.style + '|' + String(r.width)) || {all: 0, direct: 0}; r.pagedays = c.all; r.direct = c.direct; r.direct_all = c.all > 0 && c.direct === c.all; }
  }
  return all;
}

// ---------------------------------------------------------------- Round LNK (B chain, 21 Dec 2026): one-step linking
// Design claude/2026-12-21_one-step-linking-design.md (docs branch). The Admin picks a new Toyota name's fabric (as the fabric
// app shows it) for each loom width it ran on; one Save writes what his two steps wrote, on the same paths: the head-group
// answer (assignments, applied to the Style map by the daily run) and, only where the head group has no link on that width,
// the head group's link (fm_link_style 'hg:<root>'). The app picks the head group (fcOneStep). No table, policy or role change.

// A name's 3-5 digit codes, as fabric_masters.codes (sorted): "(3601)", or 4 digits standing alone
function fcCodes(s) {
  const out = new Set();
  for (const m of String(s || '').matchAll(/\((\d{3,5})\)|(?<!\d)(\d{4})(?!\d)/g)) out.add(m[1] || m[2]);
  return [...out].sort();
}
// Can a fabric of this reed space (inches) run on this loom width? As fabric_masters.fits_loom: 190 cm takes one panel up to
// 192 cm; 280 cm two panels of up to 140 cm each, or one wide panel (up to 282 cm). Not a number: it may.
function fcFitsLoom(rs, width) {
  if (typeof rs !== 'number') return true;
  const cm = rs * 2.54;
  return String(width) === '190' ? cm <= 192 : cm <= 282;
}
// Width rule (Divyam, 29 Dec 2026: a warning, never a block). A linked fabric's reed space (inches) against the loom width it is linked on:
// 190 cm takes one panel up to 75.5 in. 280 cm on double panna (the usual) takes two panels of up to 55 in each; on single panna one panel
// up to 111 in. A code, or null when it fits: 'gap' no reed space (never read as a fit); 'wide' wider than the loom takes; 'panel' too wide
// for two panels while its picks are counted double; 'narrow' on single panna though two panels fit. single: the head group is on single panna.
const FC_W190_IN = 75.5, FC_PANEL_IN = 55, FC_W280_IN = 111;
function fcWidthFlag(rs, width, single) {
  if (typeof rs !== 'number' || !isFinite(rs) || rs <= 0) return 'gap';
  if (String(width) === '190') return rs > FC_W190_IN ? 'wide' : null;
  if (rs > FC_W280_IN) return 'wide';
  if (single) return rs <= FC_PANEL_IN ? 'narrow' : null;
  return rs > FC_PANEL_IN ? 'panel' : null;
}
// The warning in words, with its next step ('' when it fits). shown: the fabric's on-screen name.
function fcWidthTxt(code, shown, rs, width) {
  const n = (v) => String(Math.round(v * 100) / 100), cm = (v) => Math.round(v * 2.54);
  if (code === 'gap') return `${shown} has no reed space in the fabric app, so it cannot be checked against the ${width} cm loom. Next: enter its reed space in the fabric app`;
  if (code === 'wide') return `${shown} has a reed space of ${n(rs)} in (${cm(rs)} cm), wider than a ${width} cm loom takes (${n(String(width) === '190' ? FC_W190_IN : FC_W280_IN)} in). Next: check the link, or the reed space in the fabric app`;
  if (code === 'panel') return `${shown} has a reed space of ${n(rs)} in, too wide for two panels on a 280 cm loom (${n(FC_PANEL_IN)} in each), and its picks are counted double. Next: if it runs as one panel, switch it to single panna on Targets; if not, check the link or the reed space`;
  if (code === 'narrow') return `${shown} is on single panna, but at ${n(rs)} in two panels fit a 280 cm loom, and its picks are counted once. Next: if it runs two panels, switch single panna off on Targets`;
  return '';
}
// Every head-group link in force on d whose fabric does not pass the width rule: [{root, width, uid, shown, rs, code}], one row a
// head group and width: the greige record's where it fails, else the RFD record's. single(root, width): is that head group on single
// panna. A name's direct link ('nm:') is fcWidthNames' below.
function fcWidthRows(M, d, single) {
  const out = [], seen = new Set();
  for (const c of fcCarried(M, d).sort((a, b) => a.root.localeCompare(b.root) || String(a.width).localeCompare(String(b.width)) || ((b.link.value.greige === b.uid) - (a.link.value.greige === a.uid)))) {
    const rs = fcNum(fcVal(M.fab[c.uid] || {}, 'reed_space_in', d)), code = fcWidthFlag(rs, c.width, !!(single && single(c.root, String(c.width))));
    const k = c.root + '|' + c.width;
    if (!code || seen.has(k)) continue;
    seen.add(k); out.push({root: c.root, width: String(c.width), uid: +c.uid, shown: fcFabricName(M, c.uid, d), rs, code});
  }
  return out;
}
// The same for the names linked directly ('nm:'; Divyam, 29 Dec 2026: these too): each direct link now (fcDirectRows) whose fabric does not pass,
// [{name, width, root (the head group the loom data puts the name in; null: not on the looms), uid, shown, rs, code}], one row a name and
// width. single(root, width, name): is that name's head group on single panna.
function fcWidthNames(M, loomdays, d, single) {
  const out = [];
  for (const x of fcDirectRows(M, loomdays, d)) {
    const v = x.link.value; if (!v) continue;
    for (const u of [v.greige, v.rfd]) {
      if (u == null) continue;
      const rs = fcNum(fcVal(M.fab[u] || {}, 'reed_space_in', d)), code = fcWidthFlag(rs, x.width, !!(single && single(x.hg0, String(x.width), x.name)));
      if (code) { out.push({name: x.name, width: String(x.width), root: x.hg0, uid: +u, shown: fcFabricName(M, u, d), rs, code}); break; }
    }
  }
  return out;
}
// The twin of a master record: the one record (in the masters on d, not retired) with the same name and reed space and the
// other finish (greige <-> RFD). None, or more than one: null.
function fcTwin(M, uid, d) {
  const f = fcFabricAt(M, uid, d);
  if (!f || f.status == null) return null;
  const nm = String(f.name || '').trim().toLowerCase(), rs = fcNum(f.reed_space_in), rfd = f.finish === 'RFD';
  const hit = Object.keys(M.fab).map(Number).filter((u) => {
    if (u === +uid) return false;
    const g = fcFabricAt(M, u, d);
    return !!g && g.status != null && g.status !== 'retired' && (g.finish === 'RFD') !== rfd && String(g.name || '').trim().toLowerCase() === nm && fcNum(g.reed_space_in) === rs;
  });
  return hit.length === 1 ? hit[0] : null;
}
// A link's value -> the name the head group takes from it (hg_names.py): the greige record's on-screen name, else the RFD
// record's without "(RFD)"; null when it links no fabric
function fcLinkShown(M, v, d) {
  if (!v) return null;
  if (v.greige != null) return fcFabricName(M, v.greige, d);
  if (v.rfd != null) return fcFabricName(M, v.rfd, d).replace(/\s*\(RFD\)\s*/i, ' ').replace(/\s+/g, ' ').trim();
  return null;
}
// The Fabric list for a name on a loom width: the masters on d that are not retired (only those of the fabric app when src is
// given: {uid: src id}), by on-screen name, ★ code matches first (the name's codes against the fabric's name and design
// note, and the reed space fits the loom width; none on a costing-file name, w = '')
function fcFabricList(M, name, w, d, src) {
  const cs = new Set(fcCodes(name)), out = [];
  for (const u of Object.keys(M.fab).map(Number)) {
    if (src && !src[u]) continue;
    const f = fcFabricAt(M, u, d);
    if (!f || f.status == null || f.status === 'retired') continue;
    const fc = fcCodes(String(f.name || '') + ' ' + String(f.design_note || ''));
    const star = !!w && cs.size > 0 && fc.some((c) => cs.has(c)) && fcFitsLoom(fcNum(f.reed_space_in), w);
    out.push({uid: u, label: fcFabricName(M, u, d), finish: f.finish === 'RFD' ? 'RFD' : 'greige', star});
  }
  return out.sort((a, b) => (b.star - a.star) || a.label.localeCompare(b.label) || a.uid - b.uid);
}
// The head-group links in force on d that carry a fabric (either slot), as [{root, width, uid, link}]: a costing-file name
// joins only a group that already carries the fabric picked (design section 6.8)
function fcCarried(M, d) {
  const out = [];
  for (const [k, E] of Object.entries(M.links || {})) {
    if (!fcIsHg(k)) continue;
    const i = k.lastIndexOf('|'), e = fcInForce(E, d);
    if (!e || !e.value) continue;
    for (const u of [e.value.greige, e.value.rfd]) if (u != null) out.push({root: fcHgName(k.slice(0, i)), width: k.slice(i + 1), uid: u, link: e});
  }
  return out;
}
// Round WD1 (Divyam, 24 Dec 2026): a different reed space is always a different quality. Two links' values are one quality when a record of one and a
// record of the other are the same record, or share the fabric-app name and the reed space in whole inches, as its on-screen name shows it (53 and 53.2 are both "53"; RFD and greige are one quality).
// true; false = another quality; null = one name, but a reed space is missing on a record, so it cannot be said (never guessed); undefined = one of the
// two values no fabric.
function fcSameQual(M, a, b, d) {
  const q = (v) => (v ? [v.greige, v.rfd] : []).filter((u) => u != null).map((u) => ({u: +u, n: String(fcVal(M.fab[u] || {}, 'name', d) || '').trim().replace(/\s+/g, ' ').toLowerCase(), rs: fcNum(fcVal(M.fab[u] || {}, 'reed_space_in', d))}));
  const A = q(a), B = q(b); if (!A.length || !B.length) return undefined;
  let gap = false;
  for (const x of A) for (const y of B) {
    if (x.u === y.u) return true;
    if (!x.n || x.n !== y.n) continue;
    if (x.rs == null || y.rs == null) gap = true; else if (Math.floor(x.rs + 0.5) === Math.floor(y.rs + 0.5)) return true;
  }
  return gap ? null : false;
}
// A name that ends in " on 280 cm" twice over reads badly: "Glass 54 on 280 cm and Glass 63 on 190 cm"
const fcSidesTxt = (m) => `${m.keep.shown} on ${m.keep.width} cm and ${m.leave.shown} on ${m.leave.width} cm`;
// Every head group whose links on the two loom widths, in force on d, are not one quality (fcSameQual): [{root, same: false | null, keep, leave: {width,
// shown, value}}]. keep: the side the root stays with, the one its name says (else the one with more loom-days, else 280); leave: the side that becomes
// a quality of its own. days: {'root|width': loom-days}.
function fcMixed(M, d, days) {
  const by = {}, out = [], lc = (s) => String(s || '').trim().toLowerCase();
  for (const [k, E] of Object.entries(M.links || {})) {
    if (!fcIsHg(k)) continue;
    const i = k.lastIndexOf('|'), e = fcInForce(E, d);
    if (e && e.value) (by[fcHgName(k.slice(0, i))] = by[fcHgName(k.slice(0, i))] || {})[k.slice(i + 1)] = e.value;
  }
  for (const root of Object.keys(by).sort()) {
    const v = by[root]; if (!v['190'] || !v['280']) continue;
    const same = fcSameQual(M, v['190'], v['280'], d); if (same === true || same === undefined) continue;
    const side = (w) => ({width: w, shown: fcLinkShown(M, v[w], d), value: v[w]}), named = ['190', '280'].filter((w) => lc(fcLinkShown(M, v[w], d)) === lc(root));
    const n = (w) => (days || {})[root + '|' + w] || 0, keep = named.length === 1 ? named[0] : n('190') > n('280') ? '190' : '280';
    out.push({root, same, keep: side(keep), leave: side(keep === '190' ? '280' : '190')});
  }
  return out;
}
const fcLdDays = (ld) => { const o = {}; for (const x of ld || []) { const r = String(x.hg0 || x.hg || ''); if (r && r !== 'Unassigned') o[r + '|' + x.width] = (o[r + '|' + x.width] || 0) + 1; } return o; };
// The card "Head groups holding two qualities" and its one press (Head-group links, the Admin). inp: {M, today, loomdays: the page's (each day keyed again
// from the Style map by the next daily run), all: every loom-day the money tabs hold (older days keep the head group they were written with), hg_names,
// hg_merged, head_groups, pending: {name: its saved answer}, overrides: the loom overrides published, targets: {'width|root': the saved row}, single: the
// roots switched to single panna}. One row a mixed root: {root, same, keep, leave (each with names, looms), to: the root the leaving side takes, is_new,
// ok, why, next, writes: {answers, links, unlink, targets, single}}. ok false: not offered, with why and a Next. Writes only what is missing.
function fcSplits(inp) {
  const M = inp.M, d = inp.today, page = inp.loomdays || [], all = inp.all && inp.all.length ? inp.all : page, lc = (s) => String(s || '').trim().toLowerCase(), pend = inp.pending || {};
  const first = page.reduce((a, x) => !a || x.date < a ? x.date : a, null), rows = fcMixed(M, d, fcLdDays(page)), mixed = new Set(rows.map((r) => r.root));
  const roots = new Set(); for (const k of Object.keys(M.links || {})) if (fcIsHg(k)) roots.add(fcHgName(k.slice(0, k.lastIndexOf('|'))));
  const linkOf = (r, w, day) => fcInForce(M.links[FC_HG + r + '|' + w], day);
  return rows.map((R) => {
    const side = (s) => {
      const names = new Map();
      for (const x of all) if (String(x.hg0 || x.hg) === R.root && String(x.width) === s.width) for (const n of x.styles || []) { const k = fcStyleKey(n); if (!k) continue; if (!names.has(k)) names.set(k, {name: k, looms: new Map()}); const m = names.get(k).looms; if (!m.has(x.loom) || x.date > m.get(x.loom)) m.set(x.loom, x.date); }
      return Object.assign({}, s, {names: [...names.values()].map((n) => ({name: n.name, looms: [...n.looms.keys()].sort((a, b) => a - b)})).sort((a, b) => a.name.localeCompare(b.name))});
    };
    const keep = side(R.keep), leave = side(R.leave), w = leave.width, out = {root: R.root, same: R.same, keep, leave, to: null, is_new: false, ok: false, why: null, next: null, writes: null};
    const no = (why, next) => Object.assign(out, {why, next});
    if (R.same === null) return no(`${keep.shown} and ${leave.shown} have one name in the fabric app, but a record has no reed space, so the app cannot tell whether they are one quality`, 'Next: fill the reed space in the fabric app, then approve it on Approvals');
    const both = leave.names.filter((n) => keep.names.some((k) => k.name === n.name)).map((n) => n.name);
    if (both.length) return no(`${both.join(', ')} ran on both widths, and a name holds one head group`, 'Next: if both widths weave one fabric, correct the wrong link below; if not, ask the plant to type another style text on one of the widths');
    const ov = (inp.overrides || []).filter((o) => o && o.root === R.root && !o.ended && !(o.until && o.until <= d) && all.some((x) => x.loom === o.loom && String(x.width) === w));
    if (ov.length) return no(`loom ${ov.map((o) => o.loom).join(', ')} is booked to ${R.root} on ${w} cm by a loom override`, 'Next: end that override on Data health first');
    // the root it takes: a head group that already is this quality on the width, else a new one named after the fabric
    const have = [...roots].filter((r) => r !== R.root && !mixed.has(r)).filter((r) => { const e = linkOf(r, w, d); return !!e && fcSameQual(M, e.value, R.leave.value, d) === true; }).sort()[0];
    let to = have;
    if (!to) {
      const taken = new Set([...roots].map(lc)); for (const x of page) { taken.add(lc(x.hg0)); if (!(String(x.hg0 || x.hg) === R.root)) taken.add(lc(x.hg)); }
      for (const n of inp.hg_names || []) { taken.add(lc(n.root)); if (n.root !== R.root) taken.add(lc(n.name)); } for (const m of inp.hg_merged || []) taken.add(lc(m.root)); for (const v of Object.values(pend)) if (v) taken.add(lc(v.head_group));
      // the answers a press that stopped half way has already written name the root to go on with
      const half = leave.names.map((n) => pend[n.name]).find((v) => v && v.head_group !== R.root && (lc(v.head_group) === lc(leave.shown) || lc(v.head_group).startsWith(lc(leave.shown) + ' (')));
      to = half ? half.head_group : leave.shown; if (!half) for (let i = 2; taken.has(lc(to)); i++) to = `${leave.shown} (${i})`;
    }
    const known = roots.has(to) || page.some((x) => (x.hg0 || x.hg) === to) || (inp.head_groups || []).some((g) => lc(g) === lc(to));
    const E = M.links[FC_HG + R.root + '|' + w] || [], live = E.filter((e) => fcInForce(E, String(e.eff_from)) === e).sort((a, b) => String(a.eff_from).localeCompare(String(b.eff_from)));
    const links = live.filter((e) => !linkOf(to, w, String(e.eff_from))).map((e) => ({style: FC_HG + to, width: w, greige: e.value.greige, rfd: e.value.rfd, eff_from: String(e.eff_from), basis: e.value.basis || null}));
    // days before the page's own are not keyed again: the old link stays in force for them and ends on the page's first day
    const older = !!first && all.some((x) => x.date < first && String(x.hg0 || x.hg) === R.root && String(x.width) === w);
    const unlink = live.filter((e) => !older || String(e.eff_from) >= first).map((e) => e.id).reverse();
    const close = older && live.some((e) => String(e.eff_from) < first) ? [{style: FC_HG + R.root, width: w, greige: null, rfd: null, eff_from: first, basis: null}] : [];
    leave.from = live.length ? String(live[0].eff_from) : null;
    let n0 = !known; const answers = [];
    for (const n of leave.names) { const a = pend[n.name]; if (a && a.head_group === to) { if (a.is_new) n0 = false; continue; } answers.push({style: n.name, head_group: to, is_new: n0}); n0 = false; }
    const T = (inp.targets || {})[w + '|' + R.root], S = w === '280' && (inp.single || []).includes(R.root);
    return Object.assign(out, {to, is_new: !known, ok: true, older: older ? first : null, writes: {answers, links, close, unlink,
      targets: T && !(inp.targets || {})[w + '|' + to] ? [{width: w, hg: to, cfm: T.cfm ?? null, rpm: T.rpm ?? null, main: T.main ?? null}] : [], single: S && !(inp.single || []).includes(to) ? [to] : []}});
  });
}
// Does a direct link disagree with the head group's link it sits in? (either slot differs; the group has a link) Shared by
// the "Names linked directly" card (fcDirectRows) and data issue F7.
const fcDirectDiffers = (dl, gl) => !!(dl && gl && dl.value && gl.value) && (dl.value.greige !== gl.value.greige || dl.value.rfd !== gl.value.rfd);
// The direct links now (one row per name x width, its live link), with the head group the page's loom-days put the name in
// (its latest day) and that group's link in force on d, for the "Names linked directly" card
function fcDirectRows(M, loomdays, d) {
  const at = new Map();
  for (const x of loomdays || []) for (const s of x.styles || []) {
    const k = fcStyleKey(s) + '|' + String(x.width), a = at.get(k);
    if (!a || x.date >= a.date) at.set(k, {date: x.date, hg0: x.hg0 || x.hg, hg: x.hg});
  }
  const out = [];
  for (const [k, E] of Object.entries(M.links || {})) {
    if (!fcIsNm(k)) continue;
    const i = k.lastIndexOf('|'), name = fcNmName(k.slice(0, i)), w = k.slice(i + 1), cur = fcInForce(E, '9999-12-31');
    if (!cur) continue;
    const g = at.get(name + '|' + w), root = g && g.hg0 && g.hg0 !== 'Unassigned' ? String(g.hg0) : null;
    const gl = root ? fcInForce(M.links[FC_HG + root + '|' + w], d) : null;
    out.push({style: FC_NM + name, name, width: w, link: cur, hg0: root, hg: g && root ? g.hg : null, group: gl, differs: fcDirectDiffers(cur, gl)});
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.width.localeCompare(b.width));
}
// fcOneStep(inp): who joins what (design section 4), the writes of the one Save (section 3), or the refusal with its Next.
// inp: {M, name (the Toyota or costing name, as Needs a head group lists it), widths: the loom widths it ran on ([] = a
// costing-file name), pick: {width: the record picked} ({'': uid} for a costing-file name), slots: {width: {greige, rfd}}
// (the record picked and its twin), first (the name's first day), today, from (the links' date), loomdays (the page's),
// snap (the latest suggestions snapshot's rows), hg_names, hg_merged, head_groups, pending: {name: its saved answer},
// quality: false = "a new quality" chosen over a same-quality group on the other width}.
// Returns {ok: true, kind: 'fabric' | 'quality' | 'new', root, is_new, shown, line, saved, alt, writes: {answer, links,
// unlink}} or {ok: false, why, next}. Never guesses: a name it cannot place is refused with a Next.
function fcOneStep(inp) {
  const M = inp.M, today = inp.today, first = inp.first && inp.first <= today ? inp.first : today, name = String(inp.name || '');
  const W = [...new Set((inp.widths || []).map(String).filter(Boolean))].sort();
  const lc = (s) => String(s || '').trim().toLowerCase();
  const lnk = (r, w) => M.links[FC_HG + r + '|' + w] || [];
  const live = (r, w) => !!fcInForce(lnk(r, w), '9999-12-31');
  const carries = (v, u) => !!v && u != null && (v.greige === +u || v.rfd === +u);
  const ld = inp.loomdays || [], snap = inp.snap || [], HN = inp.hg_names || [], HM = inp.hg_merged || [];
  const pend = inp.pending || {}, own = pend[name] || null;
  // the head groups as the page knows them: roots that ran (and on which widths), their loom-days, the names in use
  const ran = new Set(), days = new Map(), known = new Set();
  for (const x of ld) {
    const r = String(x.hg0 || x.hg || ''); if (!r || r === 'Unassigned') continue;
    ran.add(r + '|' + String(x.width)); days.set(r, (days.get(r) || 0) + 1); known.add(r);
  }
  for (const s of snap) {
    if (!fcIsHg(s.style)) continue;
    const r = fcHgName(s.style); ran.add(r + '|' + String(s.width)); days.set(r, (days.get(r) || 0) + (+s.loomdays || 0)); known.add(r);
  }
  for (const n of HN) known.add(String(n.root));
  for (const m of HM) known.add(String(m.root));
  const hgRoots = new Set();
  for (const k of Object.keys(M.links || {})) if (fcIsHg(k)) { const r = fcHgName(k.slice(0, k.lastIndexOf('|'))); hgRoots.add(r); if (live(r, '190') || live(r, '280')) known.add(r); }
  // a root only this name's own earlier Save made (its pending answer) is not known yet: joining it again keeps is_new
  if (own && own.is_new && !ld.some((x) => (x.hg0 || x.hg) === own.head_group) && !snap.some((s) => s.style === FC_HG + own.head_group)
      && !HN.some((n) => n.root === own.head_group) && !HM.some((m) => m.root === own.head_group)) known.delete(String(own.head_group));
  const shownOf = (r, w) => {
    const n = HN.find((x) => x.root === r && (!w || String(x.width) === String(w))); if (n) return n.name;
    const m = HM.find((x) => x.root === r && (!w || String(x.width) === String(w))); return m ? (m.name || m.root) : r;
  };
  const fname = (u) => fcFabricName(M, u, today);
  const appName = (u) => lc(fcVal((M.fab[u] || {}), 'name', today));
  const pickOf = (w) => (inp.pick || {})[w];
  const slotsOf = (w) => { const s = (inp.slots || {})[w] || {}; const u = pickOf(w), f = u != null ? fcFabricAt(M, u, today) : null;
    return {greige: s.greige != null ? +s.greige : f && f.finish !== 'RFD' ? +u : null, rfd: s.rfd != null ? +s.rfd : f && f.finish === 'RFD' ? +u : null}; };
  const pickable = (u) => { const f = u != null ? fcFabricAt(M, u, today) : null; return !!f && f.status != null && f.status !== 'retired'; };
  const prim = (cand) => {
    if (cand.length === 1) return cand[0];
    const p = HN.find((n) => n.primary && cand.includes(n.primary) && cand.includes(n.root));
    if (p) return p.primary;
    return cand.slice().sort((a, b) => (days.get(b) || 0) - (days.get(a) || 0) || a.localeCompare(b))[0];
  };
  const answerOf = (root, isNew) => own && own.head_group === root && !!own.is_new === isNew ? null : {style: name, head_group: root, is_new: isNew};
  // edge 7: a group link an earlier Save made for a root that no other name uses is undone when this Save picks another root
  const unlinkOf = (root) => {
    if (!own || !own.is_new || own.head_group === root || known.has(String(own.head_group))) return [];
    if (Object.entries(pend).some(([k, v]) => k !== name && v && v.head_group === own.head_group)) return [];
    return ['190', '280'].map((w) => fcInForce(lnk(own.head_group, w), '9999-12-31')).filter(Boolean).map((e) => e.id);
  };
  const refuse = (why, next) => ({ok: false, why, next});
  // ---- a costing-file name (no loom of its own): joins the group that carries the fabric now; answer only, no link
  if (!W.length) {
    const u = pickOf('');
    if (u == null) return refuse('no fabric picked', 'Next: pick its fabric, or No fabric yet to give it a head group');
    const cand = [...new Set(fcCarried(M, today).filter((c) => c.uid === +u).map((c) => c.root))];
    if (!cand.length) return refuse(`no loom has run ${fname(u)} yet`, 'Next: link its loom name first; this name then joins it');
    // WD1: a head group that holds two qualities takes no costing name (one saved answer cannot tell them apart)
    const mx = fcMixed(M, today, fcLdDays(ld)).filter((m) => cand.includes(m.root)); for (const m of mx) cand.splice(cand.indexOf(m.root), 1);
    if (!cand.length) return refuse(`${mx[0].root} holds two qualities, ${fcSidesTxt(mx[0])}`, `Next: split ${mx[0].root} on Head-group links first`);
    const root = prim(cand), ws = [...new Set(fcCarried(M, today).filter((c) => c.uid === +u && c.root === root).map((c) => c.width))].sort(), sh = shownOf(root, ws[0]), at = ws.join(' + ');   // WD1: with the loom width that head group runs on
    return {ok: true, kind: 'fabric', root, is_new: false, shown: sh, alt: null, line: `Joins ${sh} · ${at} (it already carries this fabric)`,
      saved: `Saved: joins ${sh} · ${at} (${fname(u)}). Applies on the next daily run, or press Reload data.`, writes: {answer: answerOf(root, false), links: [], unlink: unlinkOf(root)}};
  }
  for (const w of W) {
    if (pickOf(w) == null) return refuse(`no fabric picked for ${w} cm`, `Next: pick its fabric for the ${w} cm looms, or No fabric yet to give it a head group`);
    if (!pickable(pickOf(w))) return refuse(`${fname(pickOf(w))} is not in the masters now (retired or not yet approved)`, 'Next: pick another fabric, or approve it on Approvals first');
  }
  // WD1: one name holds one head group, and a head group one quality, so a name cannot be linked to two qualities
  const word = (same) => same === null ? 'a reed space is missing on a record, so the app cannot tell whether they are one quality' : 'another reed space or name is another quality';
  if (W.length > 1) {
    const s = fcSameQual(M, slotsOf(W[0]), slotsOf(W[1]), today);
    if (s !== true) return refuse(`${fname(pickOf(W[0]))} on ${W[0]} cm and ${fname(pickOf(W[1]))} on ${W[1]} cm are not one quality (${word(s)}), and a name holds one head group`,
      s === null ? 'Next: fill the reed space in the fabric app and approve it on Approvals, or pick one fabric for both widths' : 'Next: pick one fabric for both widths, or ask the plant to type another style text on one of them; until then No fabric yet gives it a head group');
  } else if (own && own.head_group) {   // a guess approved on one width of a name already saved on the other (each width is its own guess)
    const o = W[0] === '190' ? '280' : '190', e = fcInForce(lnk(own.head_group, o), today);
    if (e && ld.some((x) => String(x.width) === o && (x.styles || []).some((n) => fcStyleKey(n) === fcStyleKey(name))) && fcSameQual(M, slotsOf(W[0]), e.value, today) === false)
      return refuse(`${name} also ran on ${o} cm and is saved as ${fcLinkShown(M, e.value, today)} there, another quality, and a name holds one head group`, 'Next: ask the plant to type another style text on one of the widths');
  }
  // R fits w: its link on w carries the fabric on every day from the name's first day to today (a change of link inside that
  // span does not fit), or it has no link on w and never ran on w
  const fits = (r, w) => {
    if (!live(r, w)) return ran.has(r + '|' + w) ? false : 'open';
    const E = lnk(r, w), at = [first].concat(E.map((e) => String(e.eff_from)).filter((d) => d > first && d <= today));
    return at.every((d) => { const e = fcInForce(E, d); return !!e && carries(e.value, pickOf(w)); }) ? 'carries' : false;
  };
  let kind = null, root = null, alt = null;
  // WD1: a root whose link on the other width is another quality is not a candidate, so a Save never goes back into a mixed root
  const other = (r) => W.length > 1 ? undefined : (() => { const e = fcInForce(lnk(r, W[0] === '190' ? '280' : '190'), today); return e ? fcSameQual(M, slotsOf(W[0]), e.value, today) : undefined; })();
  const fit0 = [...hgRoots].filter((r) => W.every((w) => fits(r, w)) && W.some((w) => fits(r, w) === 'carries')), byFab = fit0.filter((r) => other(r) === undefined || other(r) === true);
  if (!byFab.length && fit0.length) {   // the side the mixed root is named after: a second root of that name would part one quality again
    const m = fcMixed(M, today, fcLdDays(ld)).find((x) => fit0.includes(x.root) && x.keep.width === W[0]);
    if (m) return refuse(`${m.root} holds two qualities, ${fcSidesTxt(m)}`, m.same === null ? 'Next: fill the missing reed space in the fabric app and approve it on Approvals; this name then joins it' : `Next: split ${m.root} on Head-group links first; this name then joins it`);
  }
  if (byFab.length) { kind = 'fabric'; root = prim(byFab); }
  let near = '';   // WD1: a head group on the other width with this fabric's name that is not joined, and why
  if (!kind && W.length === 1) {   // the same quality on the other width (fabric-app name and reed space): exactly one group, never ran here, no link here
    const w = W[0], o = w === '190' ? '280' : '190', nm = appName(pickOf(w)), free = [...hgRoots].filter((r) => !ran.has(r + '|' + w) && !live(r, w));
    const q = free.filter((r) => other(r) === true);
    const nq = q.length || !nm ? [] : free.filter((r) => { const e = fcInForce(lnk(r, o), today); return !!e && [e.value.greige, e.value.rfd].some((u) => u != null && appName(u) === nm); });
    if (nq.length) near = nq.some((r) => other(r) === null) ? `. Not joined with ${shownOf(nq.find((r) => other(r) === null), o)} on ${o} cm: the same name, but a record has no reed space. Next: fill it in Fabric Database and approve it on Approvals before you save, if they are one quality`
      : `. ${nq.map((r) => shownOf(r, o)).join(', ')} on ${o} cm has the same name but another reed space, so it is another quality`;
    if (q.length === 1) { alt = {root: q[0], shown: shownOf(q[0], o), width: o}; if (inp.quality !== false) { kind = 'quality'; root = q[0]; } }
  }
  let base = null;
  if (!kind) {   // a new head group, named the fabric's on-screen name, " (2)" ... when the text is taken
    kind = 'new';
    base = fcLinkShown(M, slotsOf(W[0]), today) || fname(pickOf(W[0]));
    const taken = new Set();
    const lent = new Set(fit0.filter((r) => !byFab.includes(r)));   // WD1: a mixed root shows this fabric's name on this width only until it is split: the name is free
    for (const x of ld) { taken.add(lc(x.hg0)); if (!lent.has(String(x.hg0 || x.hg))) taken.add(lc(x.hg)); }
    for (const n of HN) { taken.add(lc(n.root)); if (!lent.has(String(n.root))) taken.add(lc(n.name)); }
    for (const m of HM) { taken.add(lc(m.root)); taken.add(lc(m.name)); }
    for (const g of inp.head_groups || []) taken.add(lc(g));
    for (const r of hgRoots) taken.add(lc(r));
    for (const [k, v] of Object.entries(pend)) if (k !== name && v) taken.add(lc(v.head_group));
    root = base; for (let i = 2; taken.has(lc(root)); i++) root = `${base} (${i})`;
  }
  const isNew = !known.has(root);
  const links = W.filter((w) => !live(root, w)).map((w) => Object.assign({style: FC_HG + root, width: w, eff_from: inp.from || first}, slotsOf(w)));
  // refused: an unlinked head group on that width already carries the new link's name (today's merge rule would pull its
  // loom-days under the new link)
  for (const l of links) {
    const s = lc(fcLinkShown(M, l, today));
    const clash = [...ran].map((k) => k.split('|')).filter(([r, w]) => w === l.width && r !== root && lc(r) === s && !live(r, w)).map(([r]) => r)[0];
    if (clash) return refuse(`${clash} on ${l.width} cm has no fabric link and already has this fabric's name, so its looms would join the new link`,
      `Next: link ${clash} on Head-group links first if it is this fabric (this name then joins it), or pick another fabric`);
  }
  // today's merge rule by itself: another linked group whose fabric has the same on-screen name on that width shows as one
  const merges = [];
  for (const l of links) {
    const s = lc(fcLinkShown(M, l, today));
    for (const r of hgRoots) { if (r === root) continue; const e = fcInForce(lnk(r, l.width), '9999-12-31'); if (e && s && lc(fcLinkShown(M, e.value, today)) === s) merges.push(`${shownOf(r, l.width)} on ${l.width} cm`); }
  }
  const sh = kind === 'new' ? base : shownOf(root, kind === 'quality' ? alt.width : W.find((w) => live(root, w)));
  const linkWords = links.length ? `; links it on ${links.map((l) => l.width).join(' and ')} cm` : '';
  const line = (kind === 'fabric' ? `Joins ${sh} on ${W.join(' and ')} cm (it already carries this fabric)${linkWords}`
    : kind === 'quality' ? `Joins ${sh}, same quality on ${alt.width} cm${linkWords}`
    : `Makes a new head group, shown as ${base}${near}`) + (merges.length ? `. It shows as one head group with ${merges.join(', ')}, each keeping its own link` : '');
  const fabs = W.map((w) => `${fname(pickOf(w))} on ${w} cm`).join(', ');
  const saved = `Saved: ${kind === 'new' ? `a new head group, shown as ${base}` : `joins ${sh}`} (${fabs}). Applies on the next daily run, or press Reload data. Its looms are valued once a fabric read has copied their loom-days (hourly).`;
  return {ok: true, kind, root, is_new: isNew, shown: sh, alt, line, saved, writes: {answer: answerOf(root, isNew), links, unlink: unlinkOf(root)}};
}

// When the sync last saved, against the last good read (Round F-2). saved: the latest fm_link_suggestions.created_at (null if
// none); lastOk: the latest fabric_reads started_at with status 'ok'; now: ms; paused: the sync switch; ctl: the viewer can
// press Check now (the admin). A read's sync finishes within its step limit (9 min), so for 15 minutes after a read it is
// "being saved", not behind. Returns {k: 'ok'|'saving'|'behind'|'none'|'paused', text}; when(t) formats a time.
const FC_SYNC_GRACE_MIN = 15;
function fcSyncLine(o, when) {
  const ms = (t) => t ? Date.parse(t) : NaN, saved = ms(o.saved), ok = ms(o.lastOk);
  const next = o.ctl ? 'Next: tap Check now on Fabric health; if it is still behind after that read, the Fabric read run on GitHub says why.' : 'Next: tell Divyam.';
  if (o.paused) return {k: 'paused', text: `The sync is paused${isFinite(saved) ? `; it last saved ${when(o.saved)}` : ''}: head groups new since then have no code matches, and their loom-days are not valued. ${o.ctl ? 'Next: switch it back on under Switches on Fabric masters.' : 'Next: tell Divyam.'}`};
  if (!isFinite(saved)) return isFinite(ok) && o.now - ok > FC_SYNC_GRACE_MIN * 60e3
    ? {k: 'behind', text: `The sync has not saved since the first import, though the fabric app was read ${when(o.lastOk)}. ${next}`}
    : {k: 'none', text: `The sync has not saved yet. Next: it saves after the next fabric read${o.ctl ? ' (or tap Check now on Fabric health)' : ''}.`};
  if (!isFinite(ok) || saved >= ok) return {k: 'ok', text: `Sync last saved ${when(o.saved)}, after the last read.`};
  if (o.now - ok <= FC_SYNC_GRACE_MIN * 60e3) return {k: 'saving', text: `Sync last saved ${when(o.saved)}; the read of ${when(o.lastOk)} is still being saved. Next: refresh this screen in a few minutes.`};
  return {k: 'behind', text: `Sync last saved ${when(o.saved)}, before the last read (${when(o.lastOk)}): that read's head groups, code matches, approval requests and loom-days were not saved, so new loom-days are not valued yet. ${next}`};
}
