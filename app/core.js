// W2 Looms · app/core.js — Shared state and helpers: D (the data), W (width), TAB, formatting, el() and the card/table builders.
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// Email sign-in is the only way in (switchover, 14 Nov 2026): the data, targets and answers come from the database (Supabase).
// The passcode view and the public sealed files are gone. MODE stays so older checks read the same; it is always 'db'.
const MODE = 'db';
try { localStorage.removeItem('w2-passcode'); localStorage.removeItem('w2-mode'); } catch (e) {}   // left over from the passcode view
let D = null, W = '190', TAB = 'actions';
let db = null, assigned = {}, TG = {}, targetsLoaded = false;
const BM = new Map();
// view state
const OPEN = new Set(); const SHOWALL = {};
const ASSIGN_OPEN = {}; // per list; unset = automatic: open while a loom's style name is unsaved (costing-only names start closed)
let PMODE = 'bm', PVIEW = 'loom', PALL = false, PW = 'all', CMODE = 'bm', CVIEW = 'loom', CALL = false, EMODE = 'bm', EVIEW = 'loom', EALL = false, WPER = 'day', WQ = '';
// Loom-wise / Head-group-wise switch on every bar chart that can be read either way (Divyam, 12 Nov 2026): one state per
// chart id, remembered per browser (w2-bar-view), default loom-wise. The tables keep their own Loom-wise / Quality-wise switch.
const BVIEW = (() => { try { const v = JSON.parse(localStorage.getItem('w2-bar-view') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
// A view choice kept on this device (never data: the fabric screens keep no masters on the device, see test_fabric_guards).
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const bv = (id) => BVIEW[id] === 'hg' ? 'hg' : 'loom';
// Round V1 (Divyam, 30 Nov 2026): Group by quality, one switch per tab, kept in memory for the visit (never saved).
const GBQ = {};
const gbq = () => !!GBQ[TAB];
function bvSeg(id, redraw) {
  const b = (v, t) => el('button', {type: 'button', 'aria-pressed': bv(id) === v ? 'true' : 'false', text: t, onclick: () => {
    BVIEW[id] = v; try { localStorage.setItem('w2-bar-view', JSON.stringify(BVIEW)); } catch (e) {} (redraw || render)(); }});
  return el('div', {class: 'seg', role: 'group', 'aria-label': 'Bars by', 'data-bv': id}, b('loom', 'Loom-wise'), b('hg', 'Head-group-wise'));
}
// Round E1 (audit H1, Divyam 29 Nov 2026: "move all"): every limit lives in the Config Sheet's Settings tab, one copy each.
// LIM_DEF is only the fallback for data made before a run carried the key (pipeline/limits.py LIMITS holds the same values;
// tests/test_round_e1.py keeps the two equal). LIM(k) = the Settings tab's value (the loom data's settings; the money limits
// from the owner-only cost checks, limSetOwn), else the built-in value. limMissing() lists the keys that fell back.
const LIM_DEF = {erpm_target_pct: 93, pressure_tol_kgf: 0.1, min_run_min: 60, off_long_min: 240, off_ignore_min: 10, low_eff_days: 3, low_eff_window: 5,
  gap_bands_pct: [2, 5, 10, 25], gap_none_pct: 0.05, month_days: 30, er_window_days: 30, er_min_days: 10, er_r2_min: 0.7, er_outlier_sd: 3,
  fold_own_min_days: 7, correction_min_rs: 500, backup_late_h: 26, cut_piece_rs: 60, tpm_extra_rs_kg: 50, shift_min_one: 650, shift_min_both: 1300,
  wow_rpm_ratio: 0.98, wow_eff_pts: 3, wow_apk_ratio: 1.03, sc_tol_rs: 0.5, sc_tol_picks: 10, sc_tol_paise: 0.001,
  cost_fixed_lines: ['BANK INSTTALMENT', 'STAFF', 'SECURITY', 'COMPRESSOR MAINT.', 'OTHER CASE', 'PINNIG', 'FOOD+TEA', 'MAHARAJ', 'REED', 'FOOL']};
const LIM_OWNER = ['correction_min_rs', 'tpm_extra_rs_kg', 'sc_tol_rs'];   // money: never in the loom data every role reads
let LIM_OWN = {}, LIM_OWN_MISS = null;
const limSetOwn = (o, miss) => { LIM_OWN = o && typeof o === 'object' ? o : {}; LIM_OWN_MISS = Array.isArray(miss) ? miss : null; };
const limGood = (k, v) => { const d = LIM_DEF[k];
  if (!Array.isArray(d)) return typeof v === 'number' && isFinite(v) && v >= 0;
  if (!Array.isArray(v)) return false;
  return typeof d[0] === 'number' ? v.length === d.length && v.every((x, i) => typeof x === 'number' && isFinite(x) && x > 0 && (!i || x > v[i - 1]))
    : v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== ''); };
function LIM(k) {
  const st = (typeof D !== 'undefined' && D && D.settings) || {}, v = LIM_OWNER.includes(k) ? LIM_OWN[k] : st[k];
  return limGood(k, v) ? v : LIM_DEF[k];
}
// The keys this view fell back on: the daily run's own list (settings_missing) when the data has one, else every key the
// data does not carry; the money keys only for the owner (from the cost checks).
function limMissing(owner) {
  const st = (typeof D !== 'undefined' && D && D.settings) || {}, sm = typeof D !== 'undefined' && D && Array.isArray(D.settings_missing) ? D.settings_missing : null;
  const loom = Object.keys(LIM_DEF).filter((k) => !LIM_OWNER.includes(k) && (sm ? sm.includes(k) : !limGood(k, st[k])));
  const own = !owner ? [] : LIM_OWN_MISS ? LIM_OWNER.filter((k) => LIM_OWN_MISS.includes(k)) : LIM_OWNER.filter((k) => !limGood(k, LIM_OWN[k]));
  return loom.concat(own);
}
const MIN_RUN = () => LIM('min_run_min');
const fxCorMin = () => '₹' + LIM('correction_min_rs').toLocaleString('en-IN');   // Corrections: a move of this much or more (owner only)   // a loom-day counts on the loom screens from this many minutes run (audit Q11: kept as is)
const KGF = 0.980665, PATM = 1.01325;

const $ = (s, r = document) => r.querySelector(s);
// N chain N4: the Owner role is told "tell Divyam" where a next step says "tell the owner" (that is Divyam, the Admin); every
// other role keeps "tell the owner" (REVIEW_RULES). One place, so every screen, Working and note follows.
const owText = (v) => typeof v === 'string' && v.includes(' the owner') && typeof isOwnerRole === 'function' && isOwnerRole()
  ? v.replace(/\b([Tt])ell the owner\b/g, '$1ell Divyam').replace(/\bthe owner assigns it\b/g, 'Divyam assigns it') : v;
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v; else if (k === 'text') n.textContent = owText(v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(owText(String(k))));
  return n;
};
const ok = (x) => x != null && isFinite(x);
const f0 = (x) => !ok(x) ? '—' : Math.round(x).toLocaleString('en-IN');
const f1 = (x) => !ok(x) ? '—' : x.toFixed(1);
const f2 = (x) => !ok(x) ? '—' : x.toFixed(2);
const f3 = (x) => !ok(x) ? '—' : x.toFixed(3);
// Pick counts are shown in lakh picks after dividing the machine count by 39.37 (rates such as RPM stay on raw picks)
const PICK_LAKH = 39.37 * 1e5;
const dfmt = (d) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'}) : '—';
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const inW = (w) => W === 'all' || String(w) === W;
const wLabel = () => W === 'all' ? '190 + 280 cm' : W + ' cm';
const key = (w, hg) => w + '|' + hg;
const bench = (w, hg) => BM.get(key(w, hg)) || null;
const tgt = (w, hg) => TG[key(w, hg)] || null;
const tgtId = (w, hg) => (w + '__' + hg).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 150);
const S = () => (D && D.settings) || {};
const UNITS = {rpm: 'RPM', eff: '%', cfm: 'CFM (ft³/min)', apk: 'ft³ / 1,000 picks', main: 'kgf/cm²', warp: 'breaks', warpRate: 'per 100k picks'};
