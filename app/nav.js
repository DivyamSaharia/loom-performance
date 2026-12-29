// W2 Looms · app/nav.js — Navigation, search, theme, the page table and render().
// One of the classic scripts index.html loads in order; they share one scope (no modules, no build step).
'use strict';
// ---------------------------------------------------------------- Navigation, search, theme
const ICONS = {
  bolt: ['M13 3 4 14h7l-1 7 9-11h-7l1-7z'], spin: ['M20 12a8 8 0 1 1-2.3-5.6', 'M20 4v4h-4', 'M12 12l3-2'], layers: ['M12 3 3 8l9 5 9-5-9-5z', 'M3 12.5l9 5 9-5', 'M3 16.5l9 5 9-5'],
  bars: ['M5 20v-9', 'M12 20V4', 'M19 20v-6', 'M3 20h18'], wind: ['M3 8h10a3 3 0 1 0-3-3', 'M3 12h15a3 3 0 1 1-3 3', 'M3 16h6'],
  gauge: ['M4.5 17a8.5 8.5 0 1 1 15 0', 'M12 14l4-5', ['circle', {cx: 12, cy: 14, r: 1.3}]], power: ['M12 3v8', 'M7 5.8a8 8 0 1 0 10 0'],
  warp: ['M6 4v16', 'M12 4v6', 'M12 14v6', 'M18 4v16'], trend: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'],
  target: [['circle', {cx: 12, cy: 12, r: 9}], ['circle', {cx: 12, cy: 12, r: 5}], ['circle', {cx: 12, cy: 12, r: 1.2}]],
  db: ['M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z', 'M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6', 'M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'],
  people: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  help: [['circle', {cx: 12, cy: 12, r: 9}], 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6', ['circle', {cx: 12, cy: 17, r: 0.6}]],
  sun: [['circle', {cx: 12, cy: 12, r: 4}], 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
  moon: ['M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'], brief: ['M6 3h9l3 3v15H6z', 'M9 9h6', 'M9 13h6', 'M9 17h4'], refresh: ['M20 11a8 8 0 0 0-14.6-4.5L4 8', 'M4 4v4h4', 'M4 13a8 8 0 0 0 14.6 4.5L20 16', 'M20 20v-4h-4'],
  // Round RT: an icon of its own for each screen of the setup, since the folded menu of a laptop shows the icons alone
  link: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'], book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'], approve: ['M9 11l3 3L22 4', 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'], pulse: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  rupee: ['M7 5h10', 'M7 9.5h10', 'M7 5h2.5a4.5 4.5 0 0 1 0 9H7l7 6'], ask: ['M4 5h16v11H10l-5 4v-4H4z', 'M8 9.5h8', 'M8 12.5h5'], search: [['circle', {cx: 11, cy: 11, r: 7}], 'M20 20l-4-4'], dial: ['M4.5 17a8.5 8.5 0 1 1 15 0', 'M12 14l4-5', ['circle', {cx: 12, cy: 14, r: 1.3}]], tick: [['circle', {cx: 12, cy: 12, r: 9}], 'M8 12.5l2.8 2.8L16.5 9'], dots: [['circle', {cx: 5, cy: 12, r: 1.4}], ['circle', {cx: 12, cy: 12, r: 1.4}], ['circle', {cx: 19, cy: 12, r: 1.4}]]};
function icon(name, size = 20) {
  const s = svgEl('svg', {width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'});
  for (const d of ICONS[name]) s.append(typeof d === 'string' ? svgEl('path', {d}) : svgEl(d[0], d[1]));
  return s;
}
const NAV = [['actions', 'Actions', 'bolt'], ['quality', 'Quality', 'layers'], ['benchmarks', 'Benchmarks', 'bars'], ['cfm', 'CFM', 'wind'], ['erpm', 'Effective RPM', 'spin'], ['pressure', 'Pressure', 'gauge'],
  ['utilisation', 'Stops', 'power'], ['warp', 'Warp breaks', 'warp'], ['costing', 'Costing', 'rupee'], ['targets', 'Targets', 'target']];
const TITLES = Object.assign(Object.fromEntries(NAV.map((n) => [n[0], n[1]])), {data: 'Data health', access: 'Access', fabric: 'Fabric health',
  approvals: 'Approvals', masters: 'Fabric masters', links: 'Head-group links', realisation: 'Realisation', brief: 'Daily Brief', bot: 'Ask'}, NP_TITLES);
// The admin's own screens (database mode): Access and the fabric integration's. Realisation shows only once switched on.
const ADMIN_TABS = ['access', 'fabric', 'approvals', 'masters', 'links', 'realisation'];
const FAB_NAV = [['approvals', 'Approvals', 'layers', 'approvals'], ['masters', 'Fabric masters', 'layers'], ['links', 'Head-group links', 'layers'], ['realisation', 'Realisation', 'rupee', 'corrections']];
// Reading order, not build order (11 Nov 2026): the sidebar and the More sheet are grouped Today / Looms / Money / Setup /
// Admin. Items keep their ids and classes (sb-data, sb-access, sb-fabric, sb-fx, sb-realisation): the CSS, fxAfterSignIn
// and tabAllowed hide what a role may not see, and a group whose items are all hidden hides its label (sbGroups).
// B chain BOT-2: Ask (the ask bot, the Admin's only) under Today, after the Daily Brief; on a phone under More
// MB13B (app audit change 16; the phone's five places, settled 29 Nov): the new menu, one list: the brief above Today, then the pages in the order of a morning, Fix with what waits, and Ask. Guide has its place at the foot
// Round RT (Divyam, 29 Dec 2026): the screens of the setup are in the menu again, in the two groups they had: Setup and Admin, under the pages
const GROUPS = NP_MENU ? [['', ['daily', 'today', 'floor', 'qualities', 'money', 'fix', 'bot']], ['Setup', ['targets', 'links', 'masters', 'approvals']], ['Admin', ['data', 'fabric', 'access']]] : [['Today', ['brief', 'bot', 'actions']], ['Looms', ['quality', 'benchmarks', 'cfm', 'erpm', 'pressure', 'utilisation', 'warp']], ['Money', ['costing', 'realisation']],
  ['Setup', ['targets', 'links', 'masters', 'approvals']], ['Admin', ['data', 'fabric', 'access', 'today']]];   // MB6: "New pages" (today), the Admin's only until the menu changes
const ITEMS = NP_MENU ? {daily: {label: 'Daily Brief', short: 'Brief', ic: 'brief'}, today: {label: 'Today', ic: 'bolt'}, floor: {label: 'Floor', ic: 'dial'}, qualities: {label: 'Qualities', ic: 'layers'}, money: {label: 'Money', ic: 'rupee', badge: 'corrections'},
  fix: {label: 'Fix', ic: 'tick', badge: 'fix'}, bot: {label: 'Ask', ic: 'ask', id: 'sb-bot'}, targets: {label: 'Targets', ic: 'target'}, links: {label: 'Head-group links', ic: 'link', id: 'sb-links', db: true, fx: true}, masters: {label: 'Fabric masters', ic: 'book', id: 'sb-masters', db: true, fx: true},
  approvals: {label: 'Approvals', ic: 'approve', id: 'sb-approvals', db: true, fx: true, badge: 'approvals'}, data: {label: 'Data health', ic: 'db', id: 'sb-data'}, fabric: {label: 'Fabric health', ic: 'pulse', id: 'sb-fabric', db: true}, access: {label: 'Access', ic: 'people', id: 'sb-access', db: true, badge: 'access'}} : Object.assign(Object.fromEntries(NAV.map((n) => [n[0], {label: n[1], ic: n[2]}])), {data: {label: 'Data health', ic: 'db', id: 'sb-data'}, access: {label: 'Access', ic: 'people', id: 'sb-access', db: true, badge: 'access'},
  fabric: {label: 'Fabric health', ic: 'layers', id: 'sb-fabric', db: true}, brief: {label: 'Daily Brief', short: 'Brief', ic: 'brief', id: 'sb-brief', db: true, fx: true},
  bot: {label: 'Ask', ic: 'ask', id: 'sb-bot', db: true}, today: {label: 'New pages', ic: 'layers', id: 'sb-new', db: true}}, Object.fromEntries(FAB_NAV.map((n) => [n[0], {label: n[1], ic: n[2], id: 'sb-' + n[0], db: true, fx: true, badge: n[3], hidden: n[0] === 'realisation'}])));
// The phone bar (Round D1, Divyam 29 Nov 2026): the owner's is Brief · Actions · Quality · Costing · More (CFM under More);
// every other role keeps Actions · Quality · CFM · Costing · More. Rebuilt once the owner is known (navOwnerBar).
const MOB_ALL = ['actions', 'quality', 'cfm', 'costing'], MOB_OWNER = ['brief', 'actions', 'quality', 'costing'];
// The new menu has one bar for everyone, each seeing its own (navMenu): Brief · Today · Floor · Qualities · Money · More (Fix, with its count, and Ask under More)
const MOB_NEW = ['daily', 'today', 'floor', 'qualities', 'money'];
let MOB = NP_MENU ? MOB_NEW : MOB_ALL;
// The page of the new menu the page shown belongs to (a quality's own page: Qualities; each figure of Floor: Floor), and whether the role has it
const navMine = (t = TAB) => npIs(t) ? {q: 'qualities', sheet: 'today'}[npPage(t)] || npPage(t) : t, navMay = (id) => tabAllowed(id === 'floor' ? 'floor-weft' : id);
// What the role may not open is not in the menu; the plant's Money is its Costing
function navMenu() {
  if (!NP_MENU) return;
  for (const a of document.querySelectorAll('#sbnav [data-tab],#tabbar [data-tab],#more [data-tab]')) { const id = a.dataset.tab; a.hidden = ME ? !navMay(id) : MODE === 'db' && (id === 'daily' || id === 'fix'); if (id === 'money') { const s = a.querySelector('span'), t = s && (s.firstChild && s.firstChild.nodeType === 3 ? s.firstChild : s); if (t && t.textContent !== npMoney()) t.textContent = npMoney(); } }
}
// One side-menu or More item (shared by buildNav and navBar)
const navItem = (id, cls, size) => { const it = ITEMS[id]; return el('a', {class: cls + (it.fx ? ' sb-fx' : ''), href: '#' + id, 'data-tab': id, id: cls === 'sb-item' ? it.id || null : null, hidden: it.hidden ? true : null},
  icon(it.ic, size), el('span', {text: it.label}), it.badge ? el('span', {class: 'badge', 'data-badge': it.badge, hidden: true}) : el('span', {class: 'sb-count', 'data-count': id})); };
const navInMode = (id) => !ITEMS[id].db || MODE === 'db';
function buildNav() {
  const item = navItem, inMode = navInMode;
  $('#sbnav').replaceChildren(...GROUPS.flatMap(([name, ids]) => { const its = ids.filter(inMode); return its.length ? [name ? el('div', {class: 'sb-grp', 'data-grp': name, text: name}) : null, ...its.map((id) => item(id, 'sb-item', 20))].filter(Boolean) : []; }));
  $('#sb-guide').replaceChildren(icon('help'), el('span', {text: 'Guide'}));
  navBar();
  const more = $('#more');
  more.addEventListener('click', (e) => { if (e.target === more) more.close(); });
  for (const a of document.querySelectorAll('.sb-nav .sb-item[data-tab="actions"]')) a.append(el('span', {class: 'badge', 'data-badge': 'actions', hidden: true}));
  $('#sb-guide').addEventListener('click', openGuide);
  $('#help').replaceChildren(icon('help', 22)); $('#help').addEventListener('click', openGuide);
  $('#refresh').replaceChildren(icon('refresh', 20)); $('#refresh-m').replaceChildren(icon('refresh', 22));
  $('#gs-icon').replaceChildren(icon('search', 18));
  $('#nq-icon').replaceChildren(icon('search', 16)); $('#nqm-icon').replaceChildren(icon('search', 18)); $('#nfind-m').replaceChildren(icon('search', 22));
  navMenu(); sbGroups();
}
// The phone bar and the More sheet, from MOB (built again when the owner signs in: navOwnerBar)
function navBar() {
  const inMode = navInMode, item = navItem;
  $('#tabbar').replaceChildren(...MOB.map((id) => { const it = ITEMS[id]; return el('a', {href: '#' + id, 'data-tab': id}, icon(it.ic, 24), el('span', {text: it.short || it.label}), el('span', {class: 'badge', 'data-badge': NP_MENU ? it.badge || id : id, hidden: true})); }),
    el('button', {type: 'button', id: 'morebtn', onclick: () => { navMoreFavs(); openDlg($('#more')); }}, icon('dots', 24), el('span', {text: 'More'}), el('span', {class: 'badge', 'data-badge': NP_MENU ? 'fix' : 'corrections', hidden: true})));   // Round B: unread realisation corrections (Realisation sits in More)
  const more = $('#more');
  more.replaceChildren(el('div', {id: 'nfav-more'}), ...GROUPS.flatMap(([name, ids]) => { const its = ids.filter((id) => inMode(id) && !MOB.includes(id) && (id !== 'brief' || MOB === MOB_OWNER)); return its.length ? [name ? el('div', {class: 'more-grp', 'data-grp': name, text: name}) : null, ...its.map((id) => { const a = item(id, 'more-item', 22); a.addEventListener('click', () => more.close()); return a; })].filter(Boolean) : []; }),
    el('a', {href: '#', onclick: (e) => { e.preventDefault(); more.close(); openGuide(); }}, icon('help', 22), el('span', {text: 'Guide'})));
}
function navOwnerBar(owner) {
  if (NP_MENU) return;
  const want = owner ? MOB_OWNER : MOB_ALL;
  if (want === MOB) return;
  MOB = want; navBar(); sbGroups();
}
// Round E: Favourites at the top of More (phone), folded, filled each time More opens.
function navMoreFavs() { const b = $('#nfav-more'); if (b) b.replaceChildren(navSignedIn() ? navFavBox(() => $('#more').close()) : ''); }
// A group label shows only while one of its items does (plant view, other admins and the Realisation switch collapse groups).
function sbGroups() {
  for (const root of ['#sbnav', '#more']) for (const g of document.querySelectorAll(root + ' [data-grp]')) {
    let n = g.nextElementSibling, any = false;
    for (; n && !n.dataset.grp; n = n.nextElementSibling) if (n.dataset.tab && !n.hidden && getComputedStyle(n).display !== 'none') any = true;
    g.hidden = !any;
  }
}

const PAGES = {actions: pageActions, quality: pageQuality, benchmarks: pageBench, pressure: pagePressure, cfm: pageCfm, erpm: pageErpm, utilisation: pageUtil, warp: pageWarp, costing: pageCosting, targets: pageTargets, data: pageData, access: pageAccess, fabric: pageFabric,
  approvals: pageApprovals, masters: pageMasters, links: pageLinks, realisation: pageRealisation, brief: pageBrief, bot: pageBot, ...NP_PAGES};   // MB6: the new pages (frame.js)
for (const t of TB_TABS) PAGES[t] = tbPage(t, PAGES[t]);   // CQ chain CQ5 (24 Dec 2026): "Today on this tab" at the top of nine tabs (brief.js)
// The names that wait for a head group: the badge on Actions, and Fix (MB6). CQF: the costing file's names not sure too; MB2: and the looms on another quality there
const navPending = () => [...(D.unassigned || []), ...(typeof costNames === 'function' ? costNames().filter((u) => !u.old) : [])].filter((u) => !assigned[u.style]).length + (typeof ovrOpen === 'function' ? ovrOpen().filter((x) => !x.saved).length : 0);
// MB13B: what waits on Fix, beside Fix in the menu and on More (the phone); worked out just after the redraw, so no page waits for it. Hidden while part of it is still being read
let FIXB = 0;
function navFixBadge() {
  clearTimeout(FIXB); FIXB = setTimeout(() => {
    let n = null; try { n = D && tabAllowed('fix') ? fpWaits() : null; } catch (e) { n = null; }
    for (const b of document.querySelectorAll('[data-badge="fix"]')) { b.hidden = !n; b.textContent = n || ''; b.title = n ? `${n} waiting on Fix` : ''; }
  }, 60);
}
function render() {
  if (!D) return;
  if (typeof VISIT !== 'undefined' && VISIT && TAB !== VISIT.tab) brVisitEnd(false);   // Round D1: leaving the tab ends a visit from the brief
  document.body.classList.toggle('botok', typeof fxIsAdmin === 'function' && fxIsAdmin());   // B chain BOT-2: Ask shows for the Admin only (style.css)
  if (typeof bSync === 'function') bSync();   // Round B1: the costing basis, per email (user_prefs 'basis')
  for (const b of document.querySelectorAll('.segmented[aria-label="Loom width"] button')) b.setAttribute('aria-pressed', b.dataset.w === W ? 'true' : 'false');
  const np = npIs();   // MB6: a new page draws its own header, width row and filters
  { const a = $('.app'); if (a) a.classList.toggle('mk', np); const h = $('#ptitle'); if (h) h.hidden = np; }
  for (const a of document.querySelectorAll('[data-tab]')) { if (a.dataset.tab === TAB || (NP_MENU ? a.dataset.tab === navMine() : np && a.dataset.tab === 'today')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  const mb = $('#morebtn'); if (mb) { if (!MOB.includes(NP_MENU ? navMine() : TAB)) mb.setAttribute('aria-current', 'page'); else mb.removeAttribute('aria-current'); }
  const pendingNames = navPending();
  for (const bd of document.querySelectorAll('[data-badge="actions"]')) { bd.hidden = !pendingNames; bd.textContent = pendingNames; }
  const nb = (D.benchmarks || []).filter((b) => inW(b.width)).length;
  for (const c of document.querySelectorAll('[data-count="benchmarks"]')) c.textContent = nb || '';
  $('#ptitle').textContent = npTitle();
  navMenu(); if (NP_MENU) navFixBadge();
  sbGroups();
  if (typeof fxNavSpark === 'function') fxNavSpark();   // Round C: 7-day realisation line beside Realisation (owner, laptop sidebar)
  document.title = `${npTitle()} · W2 Looms`;
  const main = $('#main'), old = main.querySelector(':scope>section.page:not(.pg-wait)'), place = placeTake();   // K1: the place before the rebuild
  { // only the filters that change what the tab shows: Costing, Access and Data health don't follow the loom width or the day
    const noF = np || TAB === 'costing' || (ADMIN_TABS.includes(TAB) && TAB !== 'realisation');   // Realisation follows the width and the day (12 Nov 2026)
    const fl = $('.filters'); if (fl) fl.hidden = noF;
    const wb = $('#wbar'); if (wb) { const off = noF || TAB === 'pressure' || TAB === 'data' || TAB === 'brief' || TAB === 'bot'; wb.hidden = off; if (off) wb.dataset.wOff = '1'; else delete wb.dataset.wOff; }   // Round A2: the sticky width row (one compressor: none on Pressure); Round D1: none on the brief; Round U-V: dateRowPlace may show it for the date row alone
    const gs = $('#gsearch'); if (gs) gs.hidden = TAB === 'brief' || TAB === 'bot';   // Round D1: the brief has no table to filter (BOT-2: nor Ask)
    const dy = $('#day'); if (dy) dy.hidden = TAB === 'data' || TAB === 'bot';   // B chain BOT-2: answers are on the latest data, whatever the date chip
    // Round B1: the switch beside the date chip; Round D1: none on the brief (it is on Actual)
    const bs = $('#basis'); if (bs) { const g = typeof basisSeg === 'function' && TAB !== 'data' && TAB !== 'brief' && TAB !== 'bot' ? basisSeg() : null; if (g) bs.replaceChildren(g); else bs.replaceChildren(); bs.hidden = !g; }
    const as = $('#asof'); if (as) as.hidden = np || ADMIN_TABS.includes(TAB) && TAB !== 'realisation';
    dateRowPlace(); }
  for (const w of main.querySelectorAll(':scope>.pg-wait')) w.remove();   // an earlier redraw still waiting: this one replaces it
  WK_NOW++;   // MB13B: a new redraw: an old tab whose figures a Working needs is drawn again (working.js wkOld)
  const pg = npPart() && !npFirstCan() ? el('section', {class: 'page', id: 'pg-older'}, el('div', {class: 'loading', text: 'Loading…'})) : PAGES[TAB]();   // MB14: the older days are still on their way
  // K1 (d): a redraw of an async tab already shown keeps the old content on screen until the new content is drawn
  const wait = KEEP_TABS.includes(TAB) && RTAB === TAB && old && old.id === pg.id ? pg.querySelector('.loading') : null;
  RTAB = TAB;
  if (wait) { pg.classList.add('pg-wait'); pg.setAttribute('aria-hidden', 'true'); main.append(pg); }
  else main.replaceChildren(pg);
  const root = wait ? pg : main;
  if (TRTABS[TAB]) addRowTrendButtons(root);
  fixPlurals(root);
  jumpNav(!np && pg.matches && pg.matches('section.page') ? pg : null);
  if (wait) pageWhenDrawn(pg, () => { placeMeasure(place); main.replaceChildren(pg); pg.classList.remove('pg-wait'); pg.removeAttribute('aria-hidden'); renderSettle(place); });
  else renderSettle(place);
  navPaint();
  if (typeof VISIT !== 'undefined' && VISIT) requestAnimationFrame(() => requestAnimationFrame(brVisitPaint));   // Round D1: after the fold and table pass
  if (LD) ldRedraw();   // LD: a refresh, a save or the masters arriving, with the loom dashboard open
}
// K1 (K chain R1, audit 4 Dec 2026 S1–S3): a redraw keeps the place by an anchor, not a number. A click (or change) within
// 1.5 s before render() names the control; its card (fold key, and its index among cards with the same key) and where the
// control and the card's heading sat on the screen are noted; after the rebuild, with folds and table cuts already applied
// (renderSettle), the same control in the same card (else the card's heading) is put back at the same distance from the top.
// No anchor (no recent click, a control outside the page, a card gone): the old scroll number. The intentional jumps
// (a day picked on a chart, the Costing Day list, a tab change) still scroll after render() as before.
const KEEP_TABS = ['realisation', 'masters', 'links', 'approvals', 'fabric', 'access'];
let RTAB = null, PL_CLICK = null;
const PL_CTRL = 'button,a,input,select,textarea,label,summary,[role="button"],[role="tab"],[role="radio"]';
for (const ev of ['click', 'change']) document.addEventListener(ev, (e) => { PL_CLICK = {t: performance.now(), n: e.target}; }, true);
const plHead = (c) => c.querySelector(':scope>.cardhead>h3, :scope>summary>h3');
const plHas = (c) => { const h = plHead(c); return !!(h && foldName(h)); };
function plCard(n) { let c = n && n.closest ? n.closest('.card') : null; while (c && !plHas(c)) c = c.parentElement ? c.parentElement.closest('.card') : null; return c; }
const plCards = (root, k) => [...root.querySelectorAll('.card')].filter((c) => plHas(c) && foldKey(c, plHead(c)) === k);
const plSig = (x) => x.tagName + '|' + (x.getAttribute('aria-label') || x.textContent || '').trim().replace(/\s+/g, ' ').replace(/\d[\d,.]*/g, '#');
const plShown = (x) => !!(x && x.isConnected && x.getClientRects().length);
function placeTake() {
  const a = {y: window.scrollY}, c0 = PL_CLICK, main = $('#main');
  if (!c0 || performance.now() - c0.t > 1500 || RTAB !== TAB || !main || !c0.n || !c0.n.isConnected || !main.contains(c0.n)) return a;
  const c = plCard(c0.n); if (!c) return a;
  const h = plHead(c), k = foldKey(c, h), i = plCards(main, k).indexOf(c); if (i < 0) return a;
  const x = c0.n.closest(PL_CTRL);
  if (x && c.contains(x) && !x.closest('h3')) { const s = plSig(x); a.s = s; a.j = [...c.querySelectorAll(PL_CTRL)].filter((z) => plSig(z) === s).indexOf(x); a.x = x; }
  Object.assign(a, {k, i, h});
  placeMeasure(a);
  return a;
}
// where the anchor's control and heading sit now (again just before a waiting page is swapped in: the person may have scrolled)
function placeMeasure(a) {
  if (!a.k) return;
  a.y = window.scrollY;
  a.ht = plShown(a.h) ? a.h.getBoundingClientRect().top : null;
  a.xt = plShown(a.x) ? a.x.getBoundingClientRect().top : null;
}
function placePut(a) {
  const c = a.k ? plCards($('#main'), a.k)[a.i] : null;
  let t = null, top = null;
  if (c && a.s && a.xt != null) { const x = [...c.querySelectorAll(PL_CTRL)].filter((z) => plSig(z) === a.s)[a.j]; if (plShown(x)) { t = x; top = a.xt; } }
  if (!t && c && a.ht != null && plShown(plHead(c))) { t = plHead(c); top = a.ht; }
  if (!t) { window.scrollTo(0, a.y); return; }
  const d = t.getBoundingClientRect().top - top;
  if (Math.abs(d) >= 1) window.scrollTo(0, window.scrollY + d);
}
// K1 (b): the passes that change the page's height (the Filter tables box, folds, "first 25" table cuts, gap filling, chart
// widths) run before the place is put back; the MutationObserver still runs them for other redraws.
function renderSettle(place) {
  const main = $('#main');
  applyFilter();
  collapseAll(); fillGaps(main); fitCharts(main);
  setStickTop();
  placePut(place);
}
// A waiting page is swapped in once its loading box changes (its content drawn, or an error), or after 10 s at most.
function pageWhenDrawn(pg, fn) {
  let done = false, mo = null, tm = 0;
  const go = () => { if (done) return; done = true; if (mo) mo.disconnect(); clearTimeout(tm); if (pg.isConnected && pg.classList.contains('pg-wait')) fn(); };
  if ('MutationObserver' in window) { mo = new MutationObserver(() => requestAnimationFrame(go)); mo.observe(pg, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']}); }
  else requestAnimationFrame(go);
  tm = setTimeout(go, 10e3);
}
// Sticky period bars sit just under the sticky section bar, which sits under the sticky loom-width row (Round A2): tell CSS
// how tall each is (0 when the tab has none).
function setStickTop() {
  const j = $('#main .jump'), w = $('#wbar'), r = document.documentElement.style;
  const cd = dateRowLap() ? $('#main .page>.cdayrow') : null;   // Round U-V: Costing's Day row sticks alone on a laptop
  const qt = $('#main #np-q .ldtop'), qh = qt && getComputedStyle(qt).position === 'sticky' ? qt.offsetHeight : 0;   // Round QP: a quality's page keeps its top row (Back, the day, the period) in sight; all that sticks sits under it
  r.setProperty('--q-top', qh + 'px');
  r.setProperty('--w-top', ((w && !w.hidden ? w.offsetHeight : 0) + (cd ? cd.offsetHeight : 0) + qh) + 'px');
  r.setProperty('--stick-top', (j && !j.hidden ? j.offsetHeight : 0) + 'px');
}
window.addEventListener('resize', () => { dateRowPlace(); setStickTop(); });
// Round U-V (Divyam 5 Dec 2026, design section 1): on a laptop the date chip and the Plant file · Actual switch (.frow) join
// the sticky top row (#wbar) with the loom-width switch, on every tab that shows the date chip; a tab with no width row
// (Pressure, the Daily Brief) keeps the date row alone there. On a phone the row stays where it was, under the search box.
const dateRowLap = () => window.matchMedia('(min-width: 641px)').matches;
function dateRowPlace() {
  const fr = $('.frow'), fl = $('.filters'), wb = $('#wbar'); if (!fr || !fl || !wb) return;
  const seg = wb.querySelector('.segmented'), dy = $('#day');
  const widthRow = !wb.dataset.wOff, dateOn = !fl.hidden && dy && !dy.hidden;
  if (dateRowLap() && dateOn) { if (fr.parentElement !== wb) wb.prepend(fr); }
  else if (fr.parentElement !== fl) fl.append(fr);
  if (seg) seg.hidden = !widthRow;
  wb.hidden = !widthRow && fr.parentElement !== wb;
}
// No half-empty rows anywhere in the app: in a grid of cards or charts, the last item of a short final row stretches across
// the space left (a lone card in a two-column grid takes the full width). Runs after every redraw and on resize.
const GAPGRIDS = '.grid,.split,.trgrid,.sdgrid,.kpis';   // .kpis too (R2, 11 Nov 2026): a lone fifth tile stretches across its row
function fillGaps(root) {
  for (const g of (root || document).querySelectorAll(GAPGRIDS)) {
    const kids = [...g.children].filter((c) => !c.hidden && !c.classList.contains('actbe'));   // CQ3: the Break-even tile keeps its own full row, so the tiles before it fill theirs
    for (const c of kids) if (c.dataset.gapfill) { c.style.gridColumn = ''; delete c.dataset.gapfill; }
    const tpl = getComputedStyle(g).gridTemplateColumns;
    const cols = !tpl || tpl === 'none' ? 0 : tpl.split(' ').filter((t) => parseFloat(t) > 0).length;
    const rem = cols >= 2 && kids.length >= 2 ? kids.length % cols : 0, last = rem ? kids.at(-1) : null;
    for (const c of kids) if (c === last) { c.style.gridColumn = `span ${cols - rem + 1}`; c.dataset.gapfill = '1'; }
  }
}
// Every chart is drawn at the width it is shown at, so its text stays at its real size (11 px) on a phone, in a half-width
// card and in a stretched one. A chart with a minimum width (the waterfall) scrolls sideways inside its box below it.
function fitCharts(root) {
  for (const v of (root || document).querySelectorAll('svg')) {
    if (!v.__redraw || !v.isConnected || !v.parentElement) continue;
    const cw = v.parentElement.clientWidth; if (!cw) continue;
    const t = Math.max(v.__min || 260, Math.round(cw));
    if (Math.abs(t - v.__w) > 4) v.replaceWith(v.__redraw(t));
  }
}
let GAP_RAF = 0;
const gapSoon = () => { if (!GAP_RAF) GAP_RAF = requestAnimationFrame(() => { GAP_RAF = 0; collapseAll(); fillGaps(document); fitCharts(document); }); };
if ('MutationObserver' in window) new MutationObserver(gapSoon).observe(document.documentElement, {childList: true, subtree: true});
window.addEventListener('resize', gapSoon);
document.addEventListener('toggle', gapSoon, true);   // a chart inside a <details> that has just opened
// "1 dates" → "1 date": counts written as template text get the singular when the count is exactly one.
const PLURAL = /(^|[^\d.,])1 (loom-days|looms|dates|days|lines|breaks|names|styles|files|items|head groups|qualities|entries)\b/g;
const SING = {'loom-days': 'loom-day', looms: 'loom', dates: 'date', days: 'day', lines: 'line', breaks: 'break', names: 'name', styles: 'style', files: 'file', items: 'item', 'head groups': 'head group', qualities: 'quality', entries: 'entry'};
function fixPlurals(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (n.nodeValue.includes('1 ')) { const v = n.nodeValue.replace(PLURAL, (m, a, b) => a + '1 ' + SING[b]); if (v !== n.nodeValue) n.nodeValue = v; }
}
// Section bar (every tab with 3+ sections, laptop and phone): one sticky row that never needs scrolling. It names the
// section on screen, shows as many chips as fit (Costing: its groups; other tabs: the sections), and "All sections" opens
// every section at once, grouped. Costing groups follow the page order; JMOVE puts a section into another group.
const JGROUPS = [['Why cost per pick made moved', 'Today'], ['Fixed against variable cost', 'Today'], ['Cost per pick made', 'Trends'], ['Any single expense line', 'Expenses'],
  ['Production by quality head group', 'Production'], ['B grade and cut pieces', 'B grade'], ['Month to date', 'Month'], ['File health', 'Files']];
const JMOVE = {'Stock and dispatch': 'Production'};
const jshort = (t) => t.replace(/\s·\s\d[\d,]*\s\w+$/, '').replace(/^Current vs benchmark(, best and target| and best), by loom$/, 'By loom')
  .replace(/^Benchmark, best and target vs running .*/, 'vs benchmark').replace(/^If every loom ran at its reference .*/, 'If every loom ran at reference')
  .replace(/^What (the|lowering the) .* (is )?worth$/, 'What it is worth');
let JUMP_IO = null, JUMP_DOC = null, JUMP_RO = null;
function jumpNav(page) {
  if (JUMP_IO) { JUMP_IO.disconnect(); JUMP_IO = null; }
  if (JUMP_RO) { JUMP_RO.disconnect(); JUMP_RO = null; }
  if (JUMP_DOC) { document.removeEventListener('click', JUMP_DOC); document.removeEventListener('keydown', JUMP_DOC); JUMP_DOC = null; }
  if (!page) return;
  const hs = [...page.querySelectorAll('.card>.cardhead>h3, .card>summary>h3, h3.sechead')].filter((h) => !h.closest('tr.drillrow') && h.textContent.trim());
  if (hs.length < 3) return;
  const groups = [], byName = {}; let g = null;
  const grp = (name) => byName[name] || (groups.push(byName[name] = {name, items: []}), byName[name]);
  const items = hs.map((h) => {
    const name = h.textContent.trim(), t = h.closest('.card') || h, start = page.id === 'costing' ? JGROUPS.find((x) => x[0] === name) : null;
    let gg;
    if (page.id === 'costing' && JMOVE[name]) gg = grp(JMOVE[name]);
    else { if (start || !g) g = grp(start ? start[1] : 'On this page'); gg = g; }
    const it = {name, t, g: gg}; gg.items.push(it);
    t.classList.add('jumped'); return it;
  });
  const order = groups.flatMap((gr) => gr.items); // panel and chip order: by group
  const grouped = groups.length > 1;
  const go = (it) => { if (it.t.tagName === 'DETAILS') it.t.open = true; if (it.t.classList.contains('shut')) foldSet(it.t, false); close(); it.t.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'}); };
  const now = el('div', {class: 'jnow'}, el('b', {text: items[0].name}));
  const chips = grouped ? groups.map((gr) => ({b: el('button', {type: 'button', text: gr.name, onclick: () => go(gr.items[0])}), on: (c) => c.g === gr}))
    : order.map((it) => ({b: el('button', {type: 'button', text: jshort(it.name), title: it.name, onclick: () => go(it)}), on: (c) => c === it}));
  const box = el('div', {class: 'jgroups'}, chips.map((c) => c.b));
  const panel = el('div', {class: 'jpanel', id: 'jpanel', role: 'menu', hidden: true},
    groups.map((gr) => el('div', {class: 'jg'}, el('h4', {text: gr.name}), gr.items.map((it) => (it.b = el('button', {type: 'button', role: 'menuitem', text: it.name, onclick: () => go(it)}))))));
  const all = el('button', {type: 'button', class: 'jall', 'aria-expanded': 'false', 'aria-controls': 'jpanel', onclick: (e) => { e.stopPropagation(); panel.hidden ? open() : close(); }},
    `All ${items.length}`, el('span', {class: 'w', text: ' sections'}), ' ▾');
  function open() { panel.hidden = false; all.setAttribute('aria-expanded', 'true'); const c = panel.querySelector('[aria-current="true"]'); (c || panel.querySelector('button')).focus({preventScroll: true}); }
  function close() { panel.hidden = true; all.setAttribute('aria-expanded', 'false'); }
  const nav = el('nav', {class: 'jump', 'aria-label': 'Sections on this page'}, now, box, all, panel);
  JUMP_DOC = (e) => { if (panel.hidden) return; if (e.type === 'keydown' ? e.key === 'Escape' : !nav.contains(e.target)) { close(); if (e.type === 'keydown') all.focus(); } };
  document.addEventListener('click', JUMP_DOC);
  document.addEventListener('keydown', JUMP_DOC);
  page.prepend(nav);
  // show only the chips that fit on the row; "All sections" always has every one
  const fit = () => { for (const c of chips) c.b.hidden = false; for (let k = chips.length - 1; k >= 0 && box.scrollWidth > box.clientWidth + 1; k--) chips[k].b.hidden = true; };
  requestAnimationFrame(fit);
  if ('ResizeObserver' in window) { let w = 0; JUMP_RO = new ResizeObserver(() => { if (nav.clientWidth !== w) { w = nav.clientWidth; fit(); } }); JUMP_RO.observe(nav); }
  if ('IntersectionObserver' in window) {
    const vis = new Set();
    JUMP_IO = new IntersectionObserver((es) => {
      for (const e of es) e.isIntersecting ? vis.add(e.target) : vis.delete(e.target);
      const cur = items.find((x) => vis.has(x.t)); if (!cur) return;
      now.replaceChildren(grouped && cur.g.name !== cur.name ? `${cur.g.name} · ` : '', el('b', {text: cur.name}));
      for (const it of items) it.b.setAttribute('aria-current', it === cur ? 'true' : 'false');
      for (const c of chips) c.b.setAttribute('aria-current', c.on(cur) ? 'true' : 'false');
    }, {rootMargin: '-60px 0px -55% 0px'});
    for (const x of items) JUMP_IO.observe(x.t);
  }
}

// Access and the fabric screens are the admin's only; Realisation only once Divyam has switched it on; the plant view has no
// Data health either (10 Nov 2026). The database enforces the same with RLS. N chain N4: the Owner role opens Fabric health and
// Realisation (no controls on them for it) and Targets read-only as the plant does (Divyam, 6 Dec 2026), and never Approvals,
// Fabric masters, Head-group links or Access.
const OWNER_TABS = ['fabric', 'realisation'], OWNER_NOT = ['approvals', 'masters', 'links', 'access'];
const ownerRole = () => typeof isOwnerRole === 'function' && isOwnerRole();
const tabAllowed = (t) => !!PAGES[t] && (!npIs(t) || npOpen(t)) && (t !== 'brief' || fxIsOwner()) && (t !== 'bot' || fxIsAdmin()) && (!ADMIN_TABS.includes(t) || isAdmin() || (ownerRole() && OWNER_TABS.includes(t)))
  && (!['approvals', 'masters', 'links'].includes(t) || fxIsAdmin()) && (t !== 'realisation' || fxAnalysisOn()) && !(t === 'data' && isPlant()) && !(ownerRole() && OWNER_NOT.includes(t));
function setTab(t) {
  if (npPart()) NP_WANT = null;   // MB14: another page picked while the older days load: the address the visit began with no longer counts
  t = npTake(t);   // MB6: a new page's address
  if (t === 'trends') t = 'actions';   // Round A2: the Trend card moved from Quality to Actions (with the old menu; npOld has it with the new)
  if (LD) ldDrop();   // the loom dashboard is left for a tab
  const was = TAB;
  TAB = tabAllowed(t) ? t : npHomeTab(); if (TAB !== was && typeof HGF !== 'undefined') HGF = null;   // Round L1: the head group filter lasts for the tab's visit only
  if (TAB !== was && typeof WTF !== 'undefined') WTF = null;   // B chain WT: so does the Warp type box on Warp breaks → By quality
  if (location.hash.slice(1) !== npAddr()) npHash(); npSeen(); render(); window.scrollTo(0, 0); npLand();
  if (TAB !== was && !NAV_QUIET && (NP_MENU ? TAB !== 'q' : !npIs()) && typeof navPlace === 'function') navPlace(npIs() ? navNew(TAB) : {id: 't:' + TAB, label: TITLES[TAB], sub: navTabSub(TAB)}, true);   // Round E: a tab visit
}
function busyEditing(sel) { const a = document.activeElement; return a && a.closest && a.closest(sel); }
// Unsaved edits (17 Nov 2026): what is typed in a Targets box or picked for a style is kept by box id until it is saved, so a
// redraw (another row's save, Save all, a data refresh) never wipes it. FLASH keeps a row's last message for 2 minutes across
// those redraws.
const DRAFT = new Map(), FLASH = new Map();
function draftOf(id, saved) { return DRAFT.has(id) ? DRAFT.get(id) : saved; }
function draftKeep(id, v, saved) { if (v === saved) DRAFT.delete(id); else DRAFT.set(id, v); }
function flashSet(id, cls, text) { FLASH.set(id, {cls, text, at: Date.now()}); }
function flashShow(id, node) { const f = FLASH.get(id); if (f && Date.now() - f.at < 120e3) { node.className = f.cls; node.textContent = f.text; } return node; }

// Filter (the box above the tables, since 17 Nov 2026 Round E): filters the rows of every table on the page (loom number =
// exact loom, text = head group or any cell). Finding a place (tab, card, loom, head group, Guide) is the side-menu search below.
let QF = '';
const qIn = $('#q');
function rowMatches(node, q) {
  const n = q.replace(/^loom\s*/, '').trim();
  const looms = [...node.querySelectorAll('[data-loom]')].map((e) => e.dataset.loom);
  if (/^\d+$/.test(n)) return looms.length ? looms.includes(String(+n)) : new RegExp('(^|\\D)' + n + '(\\D|$)').test(node.textContent);
  if ([...node.querySelectorAll('[data-hg]')].some((e) => e.dataset.hg.toLowerCase().includes(q)) || (node.dataset.hg || '').toLowerCase().includes(q)) return true;
  return node.textContent.toLowerCase().includes(q);
}
function applyFilter() {
  if (npIs()) return;   // MB6: a new page's tables have their own filters
  const q = QF.trim().toLowerCase(); const main = $('#main');
  let shown = 0, total = 0;
  for (const tr of main.querySelectorAll('tbody > tr')) {
    if (tr.classList.contains('drillrow') || tr.classList.contains('mark') || tr.parentElement.closest('tr.drillrow')) continue;
    total++;
    const hit = !q || rowMatches(tr, q);
    tr.hidden = !hit; if (hit) shown++;
    const nx = tr.nextElementSibling; if (nx && nx.classList.contains('drillrow')) nx.hidden = !hit;
  }
  for (const d of main.querySelectorAll('details.digrp')) d.open = q ? !!d.querySelector('tbody > tr:not([hidden])') : typeof DIGRP !== 'undefined' && DIGRP.has(d.dataset.k) ? DIGRP.get(d.dataset.k) : d.querySelectorAll('.dirow').length === 1;   // MB1: a cause with a match opens while the filter is on
  for (const b of main.querySelectorAll('.qrow')) { const hit = !q || rowMatches(b, q); b.hidden = !hit; }
  collapseTables(main, !!q);
  const fn = $('#fnote');
  fn.replaceChildren(...(q ? ['Filtering tables on this page: ', el('b', {text: `${shown} of ${total}`}), ` rows match “${QF.trim()}” `, el('button', {class: 'ghost', type: 'button', text: 'Clear', onclick: clearSearch})] : []));
}
function suggestions(raw) {
  const q = raw.trim().toLowerCase(); if (!q || !D) return [];
  const out = []; const n = q.replace(/^loom\s*/, '');
  const hgNow = D.loom_hg || {};
  if (/^\d+$/.test(n)) {
    for (const l of Object.keys(D.machine || {}).map(Number).sort((a, b) => a - b)) {
      if (!String(l).startsWith(String(+n))) continue;
      const mc = D.machine[l] || {};
      out.push({k: 'Loom', id: 'l:' + l, label: `Loom ${l}`, sub: `${mc.width} cm ${mc.type || ''} · ${hgNow[l] || 'no run'}`, go: () => openLoom(l, D.latest)});
      if (out.length >= 8) break;
    }
    for (const o of out.slice(0, 2)) { const l = +o.label.slice(5); out.push({k: 'Trends', id: 'rl:' + l, label: `Loom ${l} · all trends`, sub: `${hgNow[l] || 'no run'} · every metric, over 7 days or since its beam changeover`, go: () => openTrends({kind: 'loom', loom: l})}); }
  }
  const seen = new Map();
  for (const b of D.benchmarks || []) seen.set(key(b.width, b.hg), {w: String(b.width), hg: b.hg});
  for (const x of D.loomdays || []) if (x.hg !== 'Unassigned') seen.set(key(x.width, x.hg), {w: String(x.width), hg: x.hg});
  const hits = [...seen.values()].filter((v) => v.hg.toLowerCase().includes(q)).sort((a, b) => (W !== 'all' && (a.w === W) !== (b.w === W) ? (a.w === W ? -1 : 1) : 0) || a.hg.localeCompare(b.hg) || a.w.localeCompare(b.w));
  for (const v of hits.slice(0, 10)) {
    const nl = new Set((D.loomdays || []).filter((x) => x.date === D.latest && x.hg === v.hg && String(x.width) === v.w).map((x) => x.loom)).size;
    out.push({k: 'Head group', id: 'h:' + v.w + '|' + v.hg, label: v.hg, sub: `${v.w} cm · ${nl} loom${nl === 1 ? '' : 's'} on ${dfmt(D.latest)}`,
      go: () => { if (TAB === 'benchmarks' && bench(v.w, v.hg)) { BQ = key(v.w, v.hg); render(); } else openHg(v.hg, v.w, D.latest); }});
  }
  for (const v of hits.slice(0, 2)) out.push({k: 'Trends', id: 'rh:' + v.w + '|' + v.hg, label: `${v.hg} ${v.w} cm · all trends`, sub: 'every metric, 7 / 14 / 30 days', go: () => openTrends({kind: 'hg', w: v.w, hg: v.hg})});
  if (!/^\d+$/.test(n) && typeof fxSearchHits === 'function') out.push(...fxSearchHits(q));   // R2: fabric names (owner, analysis on)
  return out;
}
function clearSearch() { qIn.value = ''; QF = ''; $('#q-clear').hidden = true; applyFilter(); }
qIn.addEventListener('input', () => { QF = qIn.value; $('#q-clear').hidden = !QF; applyFilter(); });
qIn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.preventDefault();
  else if (e.key === 'Escape') { if (qIn.value) clearSearch(); else qIn.blur(); }
});
$('#q-clear').addEventListener('click', () => { clearSearch(); qIn.focus(); });

// ---------------------------------------------------------------- Find: search, favourites, recent, shortcuts (Round E, 17 Nov 2026)
// One search on both widths: under the logo in the side menu on a laptop (results drop below it), and a full-screen sheet
// from the search icon next to Refresh on a phone. It finds every tab and card the signed-in role can see, plus Guide
// headings, looms and head groups (suggestions() above) and, for the owner, fabrics. The cards come from drawing each tab
// once off screen (navIndex), so a role only ever finds what its own screens show; tabs whose cards arrive after the page is
// drawn, or that read the database while drawn, list their cards here (NAV_STATIC). Plant view never gets a money section.
// Favourites (the 5 most-visited tabs and cards over 30 days) and Recent (the last 10 places or searches) follow the email
// (user_prefs keys nav_visits and nav_recent). Shortcuts: 1–9 the first nine tabs, / or Ctrl/⌘ K the search, g then l a
// loom, Esc closes. Nothing here changes data.
const NAV_HEADS = ['.card>.cardhead>h3', '.card>summary>h3', 'h3.sechead'];
const NAV_MONEY = /realis|profit|sale value/i;
const NAV_STATIC = {
  // Round D1: a finding's title changes every day, so it is not a place; the two lists only when the day has a brief showing them
  brief: [() => { const r = typeof briefFor === 'function' && D ? briefFor(D.latest) : null; return r && !r.withdrawn && ((r.brief || {}).also || []).length ? 'Also noted' : null; },
    () => { const r = typeof briefFor === 'function' && D ? briefFor(D.latest) : null; return r && !r.withdrawn ? 'Not covered in this brief' : null; },
    () => typeof DI_SEARCH === 'function' ? DI_SEARCH() : null],   // Round D3 push 3: the Data issues view's sections (they open the view)
  bot: [],   // B chain BOT-2: Ask (the Admin's only) has no card to find: the tab itself, and "Ask the data" under a question
  realisation: [() => fxIsOwner() && BRIEFS.rows ? 'Today on this tab' : null, 'Corrections', 'Where the month will end: a pace, not a forecast', 'Coverage', 'Trend', 'By loom / By head group', 'By loom over time', 'What each quality earns, and the price it needs / What each loom earns', 'Per folded pick: sale value to profit', 'Realisation lost to beam stops', 'By width'],   // Round V2: By loom over time
  data: ['Last 30 days', 'Files per day', 'Backup age', () => canEdit() ? 'Reload data' : null, 'Days', 'Files', 'Other alerts', 'Settings in use'],
  links: [() => typeof fxGuessOn === 'function' && fxGuessOn() && typeof fxIsAdmin === 'function' && fxIsAdmin() ? 'Guessed links report' : null, 'Head-group links'], masters: ['Fabrics', 'Yarns', 'Switches', 'History'], approvals: [],
  fabric: ['Fabrics', 'About this read', 'Recent reads'], access: ['Requests', 'People', 'Add someone directly']};
const NAV_ALT = {'By loom / By head group': ['By loom', 'By head group'],
  'What each quality earns, and the price it needs / What each loom earns': ['What each quality earns, and the price it needs', 'What each loom earns'],   // MB4
  'Current vs benchmark, best and target, by loom': ['Current vs benchmark, best and target, by loom', 'Current vs benchmark, best and target, by head group'],
  'Current vs benchmark and best, by loom': ['Current vs benchmark and best, by loom', 'Current vs benchmark and best, by head group'],
  'Names linked directly': ['Names linked directly', 'Names linked directly (0)'], 'Head groups holding two qualities': ['Head groups holding two qualities', 'Head groups holding two qualities (0)'],   // MB6: their headings end in a count
  'Beam history': ['Beam history', 'Beam history · Ranking', 'Beam history · Start and end', 'Beam history · Length', 'Beam history · Long falls']};   // Round A2: Pressure has no target   // Round F links   // a card whose heading follows its own switch
const navGrp = (t) => (GROUPS.find((g) => g[1].includes(t)) || ['', []])[0];
const navTabSub = (t) => 'in ' + navGrp(t);   // a tab's second line: its side-menu group
// MB6: a new page in the search and in Favourites: Today is the side menu's own link ("New pages"), the others open from the row of buttons at the top of each
// MB13B: with the new menu every page is a place of its own, each figure of Floor too
const navNew = (t) => NP_MENU ? {id: 't:' + t, k: 'Page', label: t === 'money' ? npMoney() : npMeas(t) ? `Floor: ${NP_MS[npMeas(t)]}` : TITLES[t], sub: npMeas(t) ? 'one of the figures of Floor' : 'in the menu'} : {id: 't:' + t, k: t === 'today' ? 'Tab' : 'Page', label: t === 'money' ? npMoney() : TITLES[t], sub: 'New pages, being built'};
const navTabs = () => [...(NP_MENU ? Object.keys(NP_OLD).filter((t) => t !== 'trends').concat(NP_BACK, 'today') : GROUPS.flatMap((g) => g[1])), ...NP_TABS.slice(1)].filter(tabAllowed);   // MB6: with the new pages, so every check that walks the tabs draws them
const navOldTabs = () => navTabs().filter((t) => !npIs(t));   // the 1 to 9 keys and the search's old tabs: the new pages have rows of their own there
const navKeys = () => NP_MENU ? MOB_NEW.slice(1).concat('fix').filter(navMay) : navOldTabs().filter((x) => x !== 'brief' && x !== 'bot');   // the keys 1 to 9: Today, Floor, Qualities, Money, Fix (the Daily Brief takes no number: Round D1)
let NIDX = null, NIDX_T = 0, NAV_QUIET = false, NAV_BUSY = false;
const navSig = () => [D, typeof COST !== 'undefined' ? COST : null, ME && ME.role, fxAnalysisOn(), typeof FX !== 'undefined' ? FX : null, typeof BASIS !== 'undefined' ? BASIS : null];   // Round B1: a flip re-reads the index
const navFresh = () => { const g = navSig(); return !!NIDX && NIDX.sig.every((v, i) => v === g[i]); };
function navIndex() {
  if (!D) return [];
  if (navFresh()) return NIDX.items;
  NAV_BUSY = true;
  try { return navIndex0(); } finally { NAV_BUSY = false; }
}
// A Working entry is named by its tile or card as last drawn (wkScan in working.js): the built index follows the screen.
function navRelabel() {
  if (!NIDX || NAV_BUSY) return;
  for (const it of NIDX.items) if (it.wk && typeof wkLabel === 'function' && wkName(it.wk)) it.label = 'Working: ' + wkLabel(it.wk);
}
// Round Q: the words a card shows under its heading (its note and the first note in it), for the question search.
function navCardText(h) {
  const c = h.closest('.card'); if (!c) return '';
  const xs = [...c.querySelectorAll(':scope>.cardhead .note, :scope>.cardhead+.note, :scope>p.note')].slice(0, 2).map((x) => x.textContent);
  return xs.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600);
}
// MB13B: the search of the new menu: the pages and Floor's figures, their sections, the rows of All analysis, then each old tab and old card under the name it had, with where it is now. An old card with the same name in its new
// place is one row, the new one; its old id still finds it (NIDX.by), so a favourite or a recent place kept before the menu changed opens the right card
const navAt = (a, k, label, sub) => ({id: 'n:' + a, k, label, sub, a});
function navNewItems(plant) {
  const L = [...NP_NAV.map((x) => x[0]).flatMap((t) => npPage(t) === 'floor' ? NP_FLOOR : [t]).filter(tabAllowed).map(navNew), ...(tabAllowed('sheet') ? [{id: 't:sheet', k: 'Page', label: 'Shift sheet for a master, to print or save as a PDF', sub: 'from Today'}] : []), ...(tabAllowed('bot') ? [{id: 't:bot', k: 'Page', label: TITLES.bot, sub: 'in the menu'}] : [])], seen = new Set();
  const add = (it) => { const k = it.a.split('/')[0] + '|' + navNorm(it.label); if (seen.has(k) || (plant && NAV_MONEY.test(it.label))) return; seen.add(k); L.push(it); };
  for (const [t, s, n, who] of NP_SECS) if (tabAllowed(t) && (!who || (who === 'plant') === plant)) add(navAt(`${t}/s-${s}`, 'Card', n, `on ${npWhere(t)}`));
  for (const c of NP_CARDS) { if (npSetup(c.page[0])) continue;   // Round RT: a card of a tab of the setup is found on its tab, below
    const t = c.page[0] === 'floor' ? 'floor-' + (c.ms[0] || 'weft') : c.page[0]; if (tabAllowed(t) && npSee(c)) add(navAt(`${t}/${c.key}`, 'Card', c.t, `on ${npWhere(t)}, under ${t === 'daily' ? 'Also in the brief' : 'All analysis'}`)); }
  return L;
}
// The row of the search for an address (a card of several figures of Floor is one row), and the words an old name has beside it
const navAtOf = (a, at) => at.get(a) || (a.includes('/') ? [...at.values()].find((x) => x.a.split('/')[1] === a.split('/')[1]) : null);
const navNowAt = (a, at) => { const to = navAtOf(a, at); return to ? `now “${to.label}” on ${npWhere(a)}` : a.includes('/') ? `now on ${npWhere(a)}` : `now ${npWhere(a)}`; };
function navIndex0() {
  const items = NP_MENU ? navNewItems(isPlant()) : [], saved = TAB, plant = isPlant(), text = new Map(), alias = new Map(), at = new Map(items.filter((x) => x.a).map((x) => [x.a, x]));
  for (const t of navOldTabs()) {
    if (!NP_MENU || npSetup(t)) items.push({id: 't:' + t, k: 'Tab', label: TITLES[t], sub: navTabSub(t)}); else if (t !== 'bot' && t !== 'brief') items.push({id: 't:' + t, k: 'Old tab', label: TITLES[t], sub: navNowAt(npOld(t), at), a: npOld(t)});
    let names = [], notes = [];
    if (NAV_STATIC[t]) names = NAV_STATIC[t].map((x) => typeof x === 'function' ? x() : x).flat().filter(Boolean);
    else {
      try {
        TAB = t; const sec = PAGES[t](); if (typeof wkScan === 'function') wkScan(sec, t, null, true);
        const hs = [...sec.querySelectorAll(NAV_HEADS.join(','))].filter((h) => !h.closest('tr.drillrow'));
        names = hs.map((h) => navCardName(h.textContent)); notes = hs.map(navCardText);
      }
      catch (e) { names = []; notes = []; } finally { TAB = saved; }
    }
    const seen = new Set();
    names.forEach((n, i) => {
      const id = 'c:' + t + '|' + navNorm(n);
      if (!n || seen.has(id) || (plant && NAV_MONEY.test(n)) || (NP_MENU && /^Today on this tab/.test(n))) return;   // the brief's line on a tab is no card of the new pages
      seen.add(id);
      if (NP_MENU && !npSetup(t)) {   // its place now; the same name there is one row
        const a = npWent(t, n), to = navAtOf(a, at), same = to && navNorm(to.label) === navNorm(n) ? to : items.find((x) => x.a && x.id[0] === 'n' && navNorm(x.label) === navNorm(n) && npPage(x.a.split('/')[0]) === npPage(a.split('/')[0]));
        if (same) { alias.set(id, same); if (notes[i] && !text.has(same.id)) text.set(same.id, notes[i]); return; }
        items.push({id, k: 'Old name', label: n, sub: navNowAt(a, at), a});
      } else items.push({id, k: 'Card', label: n, sub: TITLES[t] + ' tab', t, card: n});
      if (notes[i]) text.set(id, notes[i]);
    });
  }
  if (!NP_MENU) for (const [t] of NP_NAV) if (tabAllowed(t)) items.push(navNew(t));
  for (const g of guideSections()) if (!(plant && NAV_MONEY.test(g.title))) {
    items.push({id: 'g:' + g.id, k: 'Guide', label: g.title, sub: 'Guide · ' + g.grp, gid: g.id});
    text.set('g:' + g.id, (g.body || []).map((b) => b && b.textContent != null ? b.textContent : String(b || '')).join(' ').replace(/\s+/g, ' ').slice(0, 3000));
  }
  // Round J: "Working: <name>" for every = mark this role can see (owner entries for the owner only; no money for the plant view)
  if (typeof wkSearchItems === 'function') for (const w of wkSearchItems()) if (!(plant && NAV_MONEY.test(w.label))) {
    items.push(w);
    const e = w.wk && w.wk.ids && typeof WK === 'object' ? WK[w.wk.ids[0]] : null;   // Round Q: its "In words" for the question search
    if (e && e.w) text.set(w.id, typeof wkLimTxt === 'function' ? wkLimTxt(e.w) : String(e.w));
  }
  NIDX = {sig: navSig(), items, by: new Map([...items.map((x) => [x.id, x]), ...alias]), text};   // text: Round Q, kept off the items
  return items;
}
// Build the index when the app is idle after a redraw, so the first search answers at once.
function navSoon() { clearTimeout(NIDX_T); NIDX_T = setTimeout(() => { if (D && !D.part && !navFresh()) { try { navIndex(); } catch (e) { return; } navPaint(); } }, 900); }
const navReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function navFindHead(name) {
  const want = (NAV_ALT[name] || [name]).map(navNorm);
  return [...document.querySelectorAll(NAV_HEADS.map((x) => '#main ' + x).join(','))].find((h) => !h.closest('tr.drillrow') && want.includes(navNorm(h.textContent)));
}
function navNote(text) {
  const m = $('#main'); if (!m) return;
  const old = m.querySelector('.navnote'); if (old) old.remove();
  const n = el('p', {class: 'note navnote', role: 'status', text}); m.prepend(n);
  setTimeout(() => n.remove(), 8000);
}
// Go to a card: open its tab, wait for the card (Realisation draws after loading), open it if folded and scroll to it.
function navGoCard(t, name) {
  if (NP_MENU && !npIs(t) && !npSetup(t)) { npGo(npWent(t, name)); return; }   // MB13B: the card's place now; Round RT: a tab of the setup has its cards itself
  if (t === 'brief' && typeof diSearchView === 'function') diSearchView(name);   // Round D3 push 3: a Data issues section opens the view
  if (TAB !== t) { NAV_QUIET = true; try { setTab(t); } finally { NAV_QUIET = false; } }
  if (TAB !== t) return;
  const until = Date.now() + 8000;
  const look = () => {
    if (TAB !== t) return;
    const h = navFindHead(name);
    if (!h) { if (Date.now() < until) setTimeout(look, 250); else navNote(`“${name}” is not on ${TITLES[t]} for the day shown: pick another day with the date chip at the top of the page, or look the card up in the Guide.`); return; }
    const c = h.closest('.card') || h;
    if (c.tagName === 'DETAILS') c.open = true;
    const hh = c.querySelector(':scope>.cardhead>h3');   // the fold state a fresh page has not applied yet counts too
    if (c.classList.contains('shut') || (hh && foldShut(c, hh))) foldSet(c, false);
    c.scrollIntoView({behavior: navReduced() ? 'auto' : 'smooth', block: 'start'});
    c.classList.add('navhit'); setTimeout(() => c.classList.remove('navhit'), 2000);
  };
  requestAnimationFrame(() => requestAnimationFrame(look));   // after the redraw's own fold and table pass
}
function navGuide(gid) {
  GUIDE_Q = '';
  pushView(() => guideView());
  requestAnimationFrame(() => { const x = panelEl().querySelector('#' + gid); if (x) x.scrollIntoView({block: 'start'}); });
}
// MB13B: the id a place kept before the menu changed has now: an old tab is the page (or the card) that took its place, an old card the card it became
function navCanon(id) {
  const v = id.slice(2), has = (k) => !NIDX || NIDX.by.has(k), page = (t) => { const a = npOld(t); return a.includes('/') && has('n:' + a) ? 'n:' + a : 't:' + a.split('/')[0]; };
  if (id.startsWith('t:') && NP_OLD[v] && v !== 'bot') return page(v);
  const day = /^c:([a-z]+)\|today on this tab$/.exec(id); if (day && NP_OLD[day[1]]) return page(day[1]);   // the brief's line on a tab is a line of its page (MB15A)
  if (id === 'c:costing|folded cost per pick' || id === 'w:J8') return isPlant() ? 'n:money/m-cpp' : 'n:money/r-perq';
  if (/^c:utilisation\|(run, stopped and powered down|powered down on|consistently low efficiency)|^w:S_cal$/.test(id)) return 'n:floor-eff/other';
  const it = id.startsWith('c:') && NIDX ? NIDX.by.get(id) : null; return !it ? id : it.id.startsWith('n:') ? it.id : has('n:' + it.a) ? 'n:' + it.a : id;   // MB15A: a card with no row of its own in the index keeps its old name's row, which opens the same place
}
// A stored place (Favourites, Recent) back to something that can be opened, or null when this role cannot see it now.
function navResolve(r) {
  if (!r || typeof r.id !== 'string' || !D) return null;
  if (NP_MENU) r = {...r, id: navCanon(r.id)};
  const p = r.id.slice(0, r.id.indexOf(':') + 1), v = r.id.slice(p.length), plant = isPlant();
  // CQF (23 Dec 2026): the step-by-step Folded cost per pick card left Costing; a kept place opens the figure by quality (the owner) or its tile
  if (NP_MENU && p === 'n:') { const it = NIDX && NIDX.by.get(r.id); return it || null; }
  if (r.id === 'c:costing|folded cost per pick' || r.id === 'w:J8') return !plant && typeof fxOn === 'function' && fxOn()
    ? {id: r.id, k: 'Card', label: 'Folded cost per pick by quality', sub: 'Actions tab', go: () => { ACTOPEN = 'fq'; setTab('actions'); }}
    : tabAllowed('costing') ? {id: r.id, k: 'Tab', label: 'Folded cost per pick', sub: 'Costing tab', go: () => setTab('costing')} : null;
  // CQ3 (23 Dec 2026): Utilisation became Stops; a kept place for one of its three old cards (or their Working) opens the card that took its place
  if (/^c:utilisation\|(run, stopped and powered down|powered down on|consistently low efficiency)|^w:S_cal$/.test(r.id)) { const it = NIDX && NIDX.by.get('c:utilisation|other lost time'); return it || (tabAllowed('utilisation') ? {id: r.id, k: 'Tab', label: 'Stops', sub: navTabSub('utilisation'), go: () => setTab('utilisation')} : null); }
  if (plant && NAV_MONEY.test(String(r.label || ''))) return null;
  if (p === 't:') return !tabAllowed(v) ? null : npIs(v) ? navNew(v) : {id: r.id, k: 'Tab', label: TITLES[v], sub: navTabSub(v)};
  if (NP_MENU && p === 'c:' && npSetup(v.split('|')[0]) && /\|today on this tab/.test(r.id)) { const t = v.split('|')[0]; return tabAllowed(t) ? {id: 't:' + t, k: 'Tab', label: TITLES[t], sub: navTabSub(t)} : null; }   // Round RT: the brief's line on a tab of the setup, kept as a place: the tab
  if (p === 'c:' || p === 'g:' || p === 'w:') { const it = NIDX && NIDX.by.get(r.id); return it || null; }   // w: a Working entry (Round J)
  if (p === 'l:') return (D.machine || {})[+v] ? {id: r.id, k: 'Loom', label: `Loom ${+v}`, sub: r.sub || '', go: () => openLoom(+v, D.latest)} : null;
  if (p === 'rl:') return (D.machine || {})[+v] ? {id: r.id, k: 'Trends', label: `Loom ${+v} · all trends`, sub: r.sub || '', go: () => openTrends({kind: 'loom', loom: +v})} : null;
  const [w, ...h] = v.split('|'), hg = h.join('|');
  if (p === 'h:' && hg) return {id: r.id, k: 'Head group', label: hg, sub: `${w} cm`, go: () => openHg(hg, w, D.latest)};
  if (p === 'rh:' && hg) return {id: r.id, k: 'Trends', label: `${hg} ${w} cm · all trends`, sub: r.sub || '', go: () => openTrends({kind: 'hg', w, hg})};
  if (p === 'q:' && r.label) return {id: r.id, k: 'Search', label: r.label, sub: 'search again', search: r.label};
  return null;
}
const navSignedIn = () => !!D;   // the loom data loads only after an email sign-in (MODE is always 'db' since the 14 Nov 2026 switchover)
// A place opened: tabs and cards count towards Favourites; every place (and a search with no place) goes into Recent.
function navPlace(it, count) {
  if (!navSignedIn() || !it || !it.id) return;
  if (count) prefSet('nav_visits', navVisit(prefGet('nav_visits'), it.id, Date.now()));
  prefSet('nav_recent', navRecentAdd(prefGet('nav_recent'), {id: it.id, label: it.label, sub: it.sub || ''}));
  navPaint();
}
function navGo(it, q) {
  if (!it) return;
  if (it.search != null) { navOpen(it.search); return; }
  if (it.ask != null) { botFromSearch(it.ask); return; }   // B chain BOT-2: "Ask the data" (never kept in Recent: a question is not saved)
  if (it.go) {   // looms, head groups, trends, fabrics
    if (it.id) navPlace(it, false); else if (q && q.trim()) navPlace({id: 'q:' + q.trim().toLowerCase(), label: q.trim(), sub: 'search again'}, false);
    it.go(); return;
  }
  if (it.a) { navPlace({...it, id: navCanon(it.id)}, true); npGo(it.a); return; }   // MB13B: a card or an old name, at its place now
  const p = it.id.slice(0, 2);
  if (p === 't:') { if (TAB === it.id.slice(2)) { window.scrollTo(0, 0); navPlace(it, true); } else setTab(it.id.slice(2)); }
  else if (p === 'c:') { navPlace(it, true); navGoCard(it.t, it.card); }
  else if (p === 'g:') { navPlace(it, false); navGuide(it.gid); }
}
// MB13B: an old place and the one it became are one favourite, with both their visits
const navVisits = () => { const V = prefGet('nav_visits'); if (!NP_MENU || !V || typeof V !== 'object') return V; const o = {}; for (const [id, a] of Object.entries(V)) { const k = navCanon(id); o[k] = [...(o[k] || []), ...(Array.isArray(a) ? a : [])]; } return o; };
const navFavList = () => navFavs(navVisits(), Date.now(), (id) => !!navResolve({id})).map((f) => navResolve({id: f.id}));
const navRecentList = () => { const seen = new Set(); return (prefGet('nav_recent') || []).map(navResolve).filter((x) => x && !seen.has(x.id) && seen.add(x.id)); };
// One row of results (the same look as the search suggestions).
function navRow(it, on, pick) {
  return el('button', {type: 'button', role: 'option', class: on ? 'on' : null, 'aria-selected': on ? 'true' : 'false', onmousedown: (e) => e.preventDefault(), onclick: pick},
    el('span', {class: 'k', text: it.k}), el('span', {class: 'nl', 'data-asis': it.search ? '' : null, text: it.label}), el('span', {class: 's', text: it.sub || ''}));   // a search kept as it was typed
}
// Favourites: a list that starts folded (side menu, the phone's search sheet, the top of More).
function navFavBox(onPick) {
  const favs = navFavList();
  return el('details', {class: 'nfav'}, el('summary', {}, 'Favourites', favs.length ? el('span', {class: 'nfn', text: ` (${favs.length})`}) : null),
    favs.length ? el('div', {class: 'nfav-list'}, favs.map((f) => el('button', {type: 'button', onclick: () => { if (onPick) onPick(); navGo(f); }},
      el('span', {class: 'nl', text: f.label}), el('span', {class: 'ns', text: f.sub}))))
      : el('p', {class: 'nempty', text: 'None yet: open a ' + (NP_MENU ? 'page' : 'tab') + ', or pick a card from the search, and the 5 you open most over the last 30 days show here.'}));
}
function navPaint() {
  const sb = $('#nfav-sb'); if (sb) { const open = sb.querySelector('details[open]'); sb.replaceChildren(navSignedIn() ? navFavBox() : ''); if (open) sb.querySelector('details').open = true; }
  if (D && !navFresh()) navSoon();
}
// ---------------------------------------------------------------- Round Q: question search
// A question of three words or more lists the best five places for it first (askRank in ask.js, over the names, the Guide's
// text and the Working's words). "Understand my question" loads a small English model (all-MiniLM-L6-v2, about 39 MB with
// its runtime) from this site's ask/ folder, once per device: the files are kept in the browser's storage (w2-ask-v1), so
// later visits load it with no download. It then re-ranks by meaning (askBlend). Nothing typed leaves the device, and it
// finds only what this role's search already finds (navIndex).
const ASK_BASE = 'ask/', ASK_CACHE = 'w2-ask-v1';
const ASK_FILES = [['ort', 'ort.wasm.bundle.min.mjs', 77024], ['wasm', 'ort-wasm-simd-threaded.wasm', 14848852], ['tok', 'tokenizer.json', 711661], ['model', 'model_quantized.onnx', 22972370]];
const ASK_MB = Math.round(ASK_FILES.reduce((n, f) => n + f[2], 0) / 1e6);
let ASKM = {st: 'off', got: 0, err: '', embed: null, vec: new Map(), qv: new Map(), busy: false, redraw: null};
const askMb = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0);
async function askGet(name, want, onBytes) {
  const url = new URL(ASK_BASE + name, location.href).href, c = typeof caches === 'object' ? await caches.open(ASK_CACHE).catch(() => null) : null;
  const hit = c && await c.match(url).catch(() => null);
  if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; }
  const r = await fetch(url, {cache: 'no-cache'});
  if (!r.ok) throw new Error(`${name}: the site answered ${r.status}`);
  const rd = r.body && r.body.getReader ? r.body.getReader() : null;
  let buf;
  if (!rd) { buf = await r.arrayBuffer(); onBytes(buf.byteLength); }
  else {
    const parts = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
    const u = new Uint8Array(n); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; }
    buf = u.buffer;
  }
  if (want && buf.byteLength !== want) throw new Error('cut');   // a download cut off part way: never kept
  let kept = false;
  if (c) kept = await c.put(url, new Response(buf.slice(0), {headers: {'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream'}})).then(() => true, () => false);
  if (!kept) ASKM.unsaved = true;
  return buf;
}
// Is the model already on this device? Then a question loads it without asking (no download).
let ASK_HAS = null;
async function askHas() {
  if (ASK_HAS != null) return ASK_HAS;
  try { const c = await caches.open(ASK_CACHE), base = new URL(ASK_BASE, location.href).href; ASK_HAS = (await Promise.all(ASK_FILES.map((f) => c.match(base + f[1])))).every(Boolean); }
  catch (e) { ASK_HAS = false; }
  return ASK_HAS;
}
async function askLoad() {
  if (ASKM.st === 'loading' || ASKM.st === 'ready') return;
  ASKM.st = 'loading'; ASKM.got = 0; ASKM.err = ''; ASKM.unsaved = false; askPaint();
  try {
    const got = {}, tick = (n) => { ASKM.got += n; askPaint(); };
    for (const [k, f, n] of ASK_FILES) got[k] = await askGet(f, n, tick);
    let ort;
    try { ort = await import(new URL(ASK_BASE + ASK_FILES[0][1], location.href).href); }
    catch (e) { const u = URL.createObjectURL(new Blob([got.ort], {type: 'text/javascript'})); try { ort = await import(u); } finally { URL.revokeObjectURL(u); } }   // offline: the saved copy
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = got.wasm; ort.env.wasm.proxy = false;
    const sess = await ort.InferenceSession.create(new Uint8Array(got.model), {executionProviders: ['wasm']});
    const vocab = JSON.parse(new TextDecoder().decode(got.tok)).model.vocab;
    const big = (a, T) => new ort.Tensor('int64', BigInt64Array.from(a, (x) => BigInt(x)), [1, T]);
    ASKM.embed = async (texts) => {
      const out = [];
      for (const t of texts) {
        const ids = wpEncode(t, vocab), T = ids.length;
        const r = await sess.run({input_ids: big(ids, T), attention_mask: big(ids.map(() => 1), T), token_type_ids: big(ids.map(() => 0), T)});
        const o = r[sess.outputNames[0]]; out.push(askPool(o.data, T, o.dims[2]));
      }
      return out;
    };
    ASKM.st = 'ready'; ASK_HAS = true;
  } catch (e) { askFail(e); }
  askPaint();
}
// Why it failed, in plain words (the technical text is kept in ASKM.raw, never shown).
function askFail(e) {
  const m = String((e && e.message) || e || ''); ASKM.st = 'failed'; ASKM.raw = m.slice(0, 300);
  ASKM.err = m === 'cut' ? 'the download was cut off part way' : /answered 404/.test(m) ? 'its files are missing on the site' : /answered/.test(m) ? 'the site did not send its files'
    : /fetch|network|load failed|offline/i.test(m) ? 'no connection' : /memory|allocat|RangeError/i.test(m) ? 'not enough memory on this device' : 'it could not start on this device';
}
function askPaint() { if (ASKM.redraw) ASKM.redraw(); }
// Read every place this role can find (once per index; a later index reads only what is new), then the question.
async function askScore(q, all) {
  if (ASKM.busy) return;
  ASKM.busy = true;
  try {
    const txt = (it) => (NIDX && NIDX.text && NIDX.text.get(it.id)) || '';
    const todo = all.filter((it) => !ASKM.vec.has(it.id + '\u0001' + askDoc(it, txt(it))));
    for (let i = 0; i < todo.length; i += 16) {
      const part = todo.slice(i, i + 16), vs = await ASKM.embed(part.map((it) => askDoc(it, txt(it))));
      part.forEach((it, j) => ASKM.vec.set(it.id + '\u0001' + askDoc(it, txt(it)), vs[j]));
      ASKM.read = Math.min(i + 16, todo.length); ASKM.toRead = todo.length; askPaint();
    }
    ASKM.toRead = 0;
    if (!ASKM.qv.has(q)) ASKM.qv.set(q, (await ASKM.embed([q]))[0]);
  } catch (e) { askFail(e); }
  finally { ASKM.busy = false; }
  askPaint();
}
// The best places for question Q among ALL: the word match, then (with the model read) the blend. {rows, by: 'words' | 'meaning'}
function askResults(q, all) {
  const txt = (it) => (NIDX && NIDX.text && NIDX.text.get(it.id)) || '', full = navNorm(q), first = (L) => { const is = (r) => navNorm(r.it.label) === full; return [...L.filter(is), ...L.filter((r) => !is(r))].slice(0, ASK_TOP).map((r) => r.it); };   // a name typed in full stands first (MB13B)
  const ranked = askRank(all, q, txt);
  const qv = ASKM.st === 'ready' ? ASKM.qv.get(q) : null;
  if (!qv) {
    if (ASKM.st === 'ready') askScore(q, all);
    else if (ASKM.st === 'off' && ASK_HAS !== false) askHas().then((h) => { if (h) askLoad(); });
    return {rows: first(ranked), by: 'words'};
  }
  const cos = new Map();
  for (const it of all) { const v = ASKM.vec.get(it.id + '\u0001' + askDoc(it, txt(it))); if (v) cos.set(it.id, askDot(qv, v)); }
  return {rows: first(askBlend(ranked, all, cos)), by: 'meaning'};
}
// The line under the question's results: the model's button, its progress, or why it could not load and what to do.
function askLine() {
  if (ASKM.st === 'ready') {
    if (ASKM.toRead) return el('div', {class: 'none askm', text: `Reading every place in the app once, to understand questions: ${ASKM.read} of ${ASKM.toRead}…`});
    return ASKM.unsaved ? el('div', {class: 'none askm', text: 'This device could not keep the question helper (its storage is full or private browsing is on), so it will download again next time. Next: free some space on the phone, or use a normal (not private) window.'}) : null;
  }
  if (ASKM.st === 'loading') return el('div', {class: 'none askm', role: 'status', text: `Downloading the question helper: ${askMb(ASKM.got)} of about ${ASK_MB} MB (only this once on this device)…`});
  const btn = el('button', {type: 'button', class: 'link askb', onmousedown: (e) => e.preventDefault(), onclick: () => askLoad(), text: ASKM.st === 'failed' ? 'Try again' : 'Understand my question'});
  if (ASKM.st === 'failed') return el('div', {class: 'none askm'}, `The question helper did not load: ${ASKM.err}. The matches above are by words. Next: check the connection (Wi-Fi is best) and `, btn, '.');
  return el('div', {class: 'none askm'}, 'Matched by words. ', btn, ` adds a small helper that runs on this device and reads what you mean: a one-time download of about ${ASK_MB} MB (Wi-Fi is best). Nothing you type is sent anywhere.`);
}
// The results list, shared by the laptop drop-down and the phone sheet.
function navFinder(inp, list, o) {
  let rows = [], sel = -1;
  const pick = (i) => { const it = rows[i]; if (!it) return; const q = inp.value; o.done(); navGo(it, q); };
  const head = (t, btn) => el('div', {class: 'nh'}, el('span', {text: t}), btn || null);
  function draw() {
    if (!navSignedIn()) { list.replaceChildren(el('div', {class: 'none', text: 'Search works once the loom data has loaded. If it does not load, press Refresh (the round-arrow icon).'})); rows = []; return; }
    const q = inp.value.trim(), parts = [];
    rows = [];
    const add = (it) => { const i = rows.length; rows.push(it); parts.push(navRow(it, i === sel, () => pick(i))); };
    if (!q) {
      if (o.favs) parts.push(navFavBox(o.done));
      const rec = navRecentList();
      parts.push(head('Recent', rec.length ? el('button', {type: 'button', class: 'link', text: 'Clear', onmousedown: (e) => e.preventDefault(), onclick: () => { prefSet('nav_recent', []); draw(); inp.focus(); }}) : null));
      if (rec.length) rec.forEach(add); else parts.push(el('div', {class: 'none', text: 'Nothing yet: open a ' + (NP_MENU ? 'page' : 'tab') + ', or pick a card, loom or head group from the search, and it shows here.'}));
    } else {
      let all = [], broke = false;
      try { all = navIndex(); } catch (e) { broke = true; }
      if (broke) parts.push(el('div', {class: 'none', text: 'Cards and Guide headings could not be listed: press Refresh (the round-arrow icon). Looms and head groups are still found.'}));
      const idx = navMatch(all, q), num = /^(loom\s*)?\d+$/i.test(q), sug = suggestions(q);
      let tc = idx.filter((x) => x.k !== 'Guide').slice(0, 10), gd = idx.filter((x) => x.k === 'Guide').slice(0, 5);
      if (!num && !broke && askIsQuestion(q)) {   // Round Q: a question lists its best places first
        const a = askResults(q, all), shown = new Set(a.rows.map((x) => x.id));
        parts.push(head(a.by === 'meaning' ? 'Best matches for your question, by meaning' : 'Best matches for your question'));
        a.rows.forEach(add);
        if (!a.rows.length) parts.push(el('div', {class: 'none', text: 'No place matches those words. Next: use the words on the screen (a card\'s title, a tile\'s name), or ask in fewer words.'}));
        const ln = askLine(); if (ln) parts.push(ln);
        tc = tc.filter((x) => !shown.has(x.id)); gd = gd.filter((x) => !shown.has(x.id));
        if (tc.length || gd.length) parts.push(head('Names that match'));
      }
      (num ? [...sug, ...tc, ...gd] : [...tc, ...sug.slice(0, 12), ...gd]).forEach(add);
      // B chain BOT-2: for the Admin, a question of three words or more gets one more line: ask the bot
      if (!num && typeof botAskLine === 'function') { const it = botAskLine(q); if (it) add(it); }
      if (/^loom\s*$/i.test(q)) parts.unshift(el('div', {class: 'none', text: 'Type the loom number, then Enter.'}));
      else if (!rows.length && !askIsQuestion(q)) parts.push(el('div', {class: 'none'}, 'Nothing matches ', el('span', {'data-asis': '', text: `“${q}”`}), `. Try a ${NP_MENU ? 'page' : 'tab'} or card name, a loom number or a head group, or ask a question in a few words.`));
    }
    if (o.keys) parts.push(el('div', {class: 'nkeys', text: (NP_MENU ? `Keys: 1–${navKeys().length} open ${navKeys().map((t) => t === 'money' ? npMoney() : ITEMS[t].label).join(', ')}` : 'Keys: 1–9 open the first nine tabs') + ' · / or Ctrl K (⌘ K on a Mac) opens this search · g then l opens a loom · Esc closes'}));
    list.replaceChildren(...parts);
  }
  inp.addEventListener('input', () => { sel = inp.value.trim() ? 0 : -1; draw(); });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && rows.length) { e.preventDefault(); sel = (sel + 1) % rows.length; draw(); }
    else if (e.key === 'ArrowUp' && rows.length) { e.preventDefault(); sel = (sel - 1 + rows.length) % rows.length; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (rows.length) pick(sel < 0 ? 0 : sel); }
    else if (e.key === 'Escape') { e.preventDefault(); if (inp.value) { inp.value = ''; sel = -1; draw(); } else o.done(); }
  });
  return {draw, reset: () => { sel = inp.value.trim() ? 0 : -1; }, live: () => list.isConnected && !list.hidden && list.getClientRects().length > 0};   // fixed lists have no offsetParent
}
// Laptop: the box under the logo, its results in a drop-down beside the side menu.
const nIn = $('#nq'), nRes = $('#nres');
function navPlaceRes() { const r = nIn.getBoundingClientRect(); nRes.style.left = Math.round(r.left) + 'px'; nRes.style.top = Math.round(r.bottom + 6) + 'px'; }
const NF = navFinder(nIn, nRes, {keys: true, done: () => { nRes.hidden = true; nIn.setAttribute('aria-expanded', 'false'); nIn.blur(); }});
function navShowRes() { navPlaceRes(); NF.draw(); nRes.hidden = false; nIn.setAttribute('aria-expanded', 'true'); }
nIn.addEventListener('focus', () => { NF.reset(); navShowRes(); });
nIn.addEventListener('input', () => { if (nRes.hidden) navShowRes(); });
nIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== nIn) { nRes.hidden = true; nIn.setAttribute('aria-expanded', 'false'); } }, 150));
window.addEventListener('resize', () => { if (!nRes.hidden) navPlaceRes(); });
// Fold-away side menu (Divyam, 29 Dec 2026): on a laptop the menu is a strip of icons and opens over the page while the
// pointer is on it (after a short wait, so a pass across it does not open it), while the keyboard is in it (/ for the
// search too) or on a tap of the strip on a touch screen. Choosing a page folds it at once, and it stays folded until the
// pointer has left. Esc or a press anywhere else folds it. No switch and nothing kept: it is always folded.
(function sbFold() {
  const sb = $('.sidebar'); if (!sb) return;
  let tO = 0, tC = 0, hold = false;
  const open = (now) => { clearTimeout(tC); clearTimeout(tO); if (hold || sb.classList.contains('sb-open')) return; tO = setTimeout(() => { sb.classList.add('sb-open'); setTimeout(() => { if (!nRes.hidden) navPlaceRes(); }, 220); }, now ? 0 : 120); };
  const shut = (now) => { clearTimeout(tO); clearTimeout(tC); tC = setTimeout(() => { const a = document.activeElement; if (!now && (sb.matches(':hover') || (a && sb.contains(a) && a.matches(':focus-visible')))) return; sb.classList.remove('sb-open'); }, now ? 0 : 280); };
  sb.addEventListener('mouseenter', () => open());
  sb.addEventListener('mouseleave', () => { hold = false; shut(); });
  sb.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) open(true); });
  sb.addEventListener('focusout', () => shut());
  sb.addEventListener('click', (e) => { if (e.target.closest('a[data-tab]')) { hold = sb.matches(':hover'); shut(true); } });
  sb.addEventListener('touchstart', (e) => { if (!e.target.closest('a[data-tab]')) open(true); }, {passive: true});
  document.addEventListener('pointerdown', (e) => { if (!sb.contains(e.target) && !e.target.closest('#nres')) shut(true); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(true); });
  const box = sb.querySelector('.sb-find .search'); if (box) box.addEventListener('click', () => { if (document.activeElement !== nIn) nIn.focus(); });
})();
// Phone: the search sheet.
const nSheet = $('#nsheet'), nInM = $('#nq-m');
const NFM = navFinder(nInM, $('#nres-m'), {favs: true, done: () => nSheet.close()});
ASKM.redraw = () => { if (NF.live()) NF.draw(); if (nSheet.open) NFM.draw(); };   // Round Q: the model's progress and its re-ranking
$('#nsheet-x').addEventListener('click', () => nSheet.close());
$('#nfind-m').addEventListener('click', () => navOpen(''));
// Open the search with TEXT typed: in the side menu on a laptop, else the sheet.
function navOpen(text) {
  if (nIn.offsetParent) { nIn.value = text; nIn.focus(); NF.reset(); navShowRes(); const n = nIn.value.length; nIn.setSelectionRange(n, n); return; }
  nInM.value = text; NFM.reset(); NFM.draw(); if (!nSheet.open) openDlg(nSheet); nInM.focus(); const n = nInM.value.length; nInM.setSelectionRange(n, n);
}
// Shortcuts: never while typing in a box, with a panel or sheet open, or with Ctrl, ⌘ or Alt held (except Ctrl/⌘ K).
let NAV_G = 0;
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || !navSignedIn()) return;
  const k = e.key, a = document.activeElement, open = document.querySelector('dialog[open]');
  const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (k === 'k' || k === 'K')) { if (open && open !== nSheet) return; e.preventDefault(); navOpen(''); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || typing || open) { NAV_G = 0; return; }
  if (k === '/') { e.preventDefault(); NAV_G = 0; navOpen(''); return; }
  if (k === 'g') { NAV_G = Date.now(); return; }
  if ((k === 'l' || k === 'L') && NAV_G && Date.now() - NAV_G < 1500) { NAV_G = 0; e.preventDefault(); navOpen('Loom '); return; }
  NAV_G = 0;
  // Round D1: the Daily Brief takes no number, so 1 is still Actions (B chain BOT-2: nor does Ask)
  if (/^[1-9]$/.test(k)) { const t = navKeys()[+k - 1]; if (t) { e.preventDefault(); if (t === TAB) window.scrollTo(0, 0); else if (NP_MENU) npGo(t); else setTab(t); } }
});

// Light / dark (follows the phone or laptop until switched here)
const isDark = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
function setTheme(t, save) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  if (save) { try { localStorage.setItem('w2-theme', t || ''); } catch (e) {} }
  $('#theme').replaceChildren(icon(isDark() ? 'moon' : 'sun', 22));
  if (D) render();
}
$('#theme').addEventListener('click', () => setTheme(isDark() ? 'light' : 'dark', true));
try { setTheme(localStorage.getItem('w2-theme') || '', false); } catch (e) { setTheme('', false); }

buildNav();
for (const b of document.querySelectorAll('.segmented[aria-label="Loom width"] button')) b.addEventListener('click', () => { W = b.dataset.w; vcSet('w2-width', W); render(); });
window.addEventListener('hashchange', () => { if (npUndone()) return; if (!ldHashed() && !guideHashed()) setTab(location.hash.slice(1)); npReturn(); });   // LD: the loom dashboard's own address first
vcOne('w2-width', ['190', '280', 'all'], (w) => { W = w; });   // B chain D2: the width row, kept with the email
TAB = NP_MENU ? PAGES[npOld(location.hash.slice(1))] ? npOld(location.hash.slice(1)) : 'today' : location.hash.slice(1) === 'trends' ? 'actions' : PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'actions';
if (!NP_MENU && location.hash.slice(1) === 'trends') history.replaceState(null, '', '#actions');
if (LD_WANT && history.state && history.state.ld && PAGES[history.state.tab]) TAB = history.state.tab;   // LD: a reload on a loom keeps the tab it was opened from
