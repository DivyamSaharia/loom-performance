// W2 Looms · app/bot.js — the Ask page: the ask bot on screen, the Admin's only (B chain BOT-2, Divyam 21 Dec 2026; design
// claude/2026-12-21_ask-bot-design.md sections 3, 6 and 7; the B chain plan section 1.8's model rule wins over the design).
// One of the classic scripts index.html loads in order, after brief.js; they share one scope (no modules, no build step).
// He types a question; the page sends it to the server function `ask` (supabase/functions/ask), which checks he is the Admin
// and relays it to the Claude API. When the model asks for a tool, the page runs it here, on the data this page has already
// loaded, with the Daily Brief's own engine (bot_calc.js on bcBase), and sends the result back, until the model calls the
// answer tool. botCheck (bot_calc.js) then confirms every number is one a tool returned; a refused answer gets one retry on
// Opus 5.5, then "could not answer". The page sends `deep` (the "Deeper answer (Opus)" switch), never a model name. Nothing is
// kept: the conversation and the switch live in this page's memory only (not on the device, not in the database). A link in
// an answer is a visit (brOpen in brief.js, as the brief's): it never changes a saved choice.
'use strict';

const BOT_KEEP = 3;             // earlier questions sent with a new one, as plain text pairs (his words, the answer's text)
const BOT_REQ_MAX = 118000;     // characters of a request: the function refuses one over 120,000
const BOT_STEPS = 10;           // model replies to one question (CQ1; it was 6): the function's LIMITS.rounds, its last kept for the answer
const BOT_ST_AGE = 5 * 60e3;    // the status call is asked again after five minutes
// The conversation (qs), the switch (deep: off each time the app opens, as he left it while it is open, never stored), the
// box's text, the function's status and the tools' base (built once per data load)
const BOTC = {qs: [], deep: false, draft: '', st: null, stAt: 0, base: null, sig: null, building: null, baseErr: '', scrollTo: null, scrollUntil: 0, back: null, off: false};

// ---------------------------------------------------------------- the states, each with its next step (design section 7)
const BOT_STATES = {
  nodeploy: 'The ask function is not on the server yet. Next: the "Deploy ask function" run puts it there; it needs the GitHub secret SUPABASE_ACCESS_TOKEN (Guide → Ask).',
  no_key: 'No API key on the server. Next: save your Console API key as the Edge Function secret ANTHROPIC_API_KEY in Supabase (Guide → Ask).',
  credit: 'This month\'s API credit is used up (or the spend limit is reached). Next: it comes back with the next billing cycle; or raise the limit or add credit in the Console.',
  offline: 'No connection. Next: check the connection and Ask again.',
  busy: 'The Claude API is busy. Next: Ask again in a minute.',
  upstream: 'The Claude API is busy. Next: Ask again in a minute.',
  rounds: 'That question needed more steps than one answer allows. Next: ask about one figure or one quality at a time.',
  size: 'That question pulled in more figures than one answer can hold. Next: ask about fewer days, one width or one quality at a time.',
  rate: 'Six questions in a minute is the most. Next: wait a minute.',
  signin: 'Your sign-in has expired. Next: tap Refresh and sign in again.',
  admin: 'The ask function answers the Admin only, and did not take this sign-in as the Admin. Next: tap Refresh and sign in with the Admin\'s email.',
  bad: 'The ask function did not accept this request. Next: press New conversation and ask again; if it repeats, ask about one figure at a time.',
  failed: 'The Claude API did not answer this one. Next: Ask again; if it repeats, ask about one figure at a time.',
  base: 'The figures could not be read on this page. Next: tap Refresh (the round-arrow icon), then ask again.'
};
const BOT_REFUSED = 'I could not give an answer whose figures all check.';
const BOT_REFUSED_NEXT = 'Next: open these, or ask about one figure or one quality at a time.';

// ---------------------------------------------------------------- the server function
// One call → the function's JSON ({ok: true, …} or {ok: false, code, text}), or a page-side code: nodeploy (the function is
// not on the server: 404), offline (no connection), signin, admin, failed. Never the browser's own words.
async function botCall(body) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return {ok: false, code: 'offline'};
  let c;
  try { c = await sbClient(); } catch (e) { return {ok: false, code: 'offline'}; }
  try {
    const {data, error} = await c.functions.invoke('ask', {body});
    if (!error) return data && typeof data === 'object' ? data : {ok: false, code: 'failed'};
    const r = error.context;
    if (r && typeof r.status === 'number') {   // an answer from the server with an error status
      if (r.status === 404) return {ok: false, code: 'nodeploy'};
      let j = null;
      try { j = await r.json(); } catch (e) { j = null; }
      if (j && typeof j.code === 'string' && BOT_STATES[j.code]) return Object.assign({}, j, {ok: false});
      if (r.status === 401) return {ok: false, code: 'signin'};
      if (r.status === 403) return {ok: false, code: 'admin'};
      return {ok: false, code: r.status >= 500 ? 'upstream' : 'failed'};
    }
    return {ok: false, code: error.name === 'FunctionsFetchError' ? 'offline' : 'failed'};
  } catch (e) { return {ok: false, code: 'offline'}; }
}
// Is the function there, with its key? Asked when the page opens, so "not set up" shows before he types.
async function botStatus(force) {
  if (BOTC.st === 'asking' || (!force && BOTC.st && Date.now() - BOTC.stAt < BOT_ST_AGE)) return;
  BOTC.st = 'asking'; botPaint();
  const r = await botCall({op: 'status'});
  BOTC.st = r && r.ok ? {ok: true, key: !!r.key} : {ok: false, code: (r && r.code) || 'failed'};
  if (BOTC.st.code !== 'offline') BOTC.off = false;   // the server answered: the connection is back
  BOTC.stAt = Date.now();
  botPaint();
}

// ---------------------------------------------------------------- the tools' base: the brief's, on this page's data
// What the base is built from (a new data load, costing, masters or data issues builds it again)
const botSig = () => [LATEST, COST, typeof FX !== 'undefined' ? FX : null, ISSUES && ISSUES.rows, CCHK, BRIEFS.rows, typeof TICKS !== 'undefined' ? TICKS.rows : null];   // CQ5: the stored briefs, for the tab_brief tool
const botFresh0 = () => !!BOTC.base && !!BOTC.sig && botSig().every((v, i) => v === BOTC.sig[i]);
// The brief's input (pipeline/brief_pack.py gather) from what the page holds: the latest loom data (panna applied, as the
// screens), the costing (Actual is COST.days), the masters as read, the saved targets (with their saved time, for target
// changes), the rate approvals (dates only), the corrections' days with what each moved, and the data issues with the
// last good sweep. tgs: the targets rows.
function botInp(tgs) {
  const L = LATEST || D;
  applyPanna(L); addErpm(L);
  const raw = typeof FX !== 'undefined' && FX && FX.raw ? FX.raw : null;
  const good = ((ISSUES && ISSUES.sweeps) || []).filter((x) => x && x.ok).map((x) => String(x.at)).sort();
  const cor = typeof FXCOR !== 'undefined' && Array.isArray(FXCOR) ? FXCOR : [];
  return {
    loom: L, costing: COST || {}, masters: raw, targets: tgs || [], tg: TG, single: [...SINGLE],
    rates: raw ? (raw.sale_rates || []).map((r) => ({fabric_uid: r.fabric_uid, field: r.field, eff_from: r.eff_from, created_at: r.created_at, mode: r.mode})) : [],
    corrections: cor.map((c) => ({id: c.id, created_at: c.created_at, days: (c.days || []).filter((d) => d && typeof d === 'object').map((d) => ({date: d.date, old: d.old, new: d.new}))})),   // MB5 (18): old and new, so a correction under a tenth is no doubt
    issues: ISSUES && Array.isArray(ISSUES.rows) ? {
      rows: ISSUES.rows.map((r) => ({key: r.key, check: r.check, state: r.state, what: r.what, days: r.days, figs: r.figs, lvl: r.lvl, looms: r.looms})),
      notes: (ISSUES.notes || []).map((n) => ({id: n.id, issue_key: n.issue_key, kind: n.kind, known_kind: n.known_kind, created_at: String(n.created_at)})),
      at: good.length ? good[good.length - 1] : null} : undefined,
    ticks: typeof TICKS !== 'undefined' ? TICKS.rows : [],   // MB5: the jobs ticked done, as events on their looms
    briefs: botBriefsOf([...new Set((BRIEFS.rows || []).map((r) => String(r.day).slice(0, 10)))].map(briefFor)),
    limits: (CCHK && CCHK.limits) || {}, wcost: typeof stopsCost === 'function' ? stopsCost(COST && COST.days) : null, made_at: new Date().toISOString()};
}
// Build the base once per data load ("Reading the figures…" while it builds). The masters load as the Realisation tab loads
// them; the data issues as the Daily Brief tab reads them; a read that fails leaves that part out (money off with no masters).
function botEnsureBase() {
  if (botFresh0()) return Promise.resolve(BOTC.base);
  if (BOTC.building) return BOTC.building;
  BOTC.building = (async () => {
    try { await fxLoad(); } catch (e) { /* no masters: the money figures say why */ }
    if (ISSUES && ISSUES.rows == null && typeof issuesLoad === 'function') { try { await issuesLoad(); } catch (e) { /* no data checks */ } }
    let tgs = [];
    try { tgs = await sbRows('targets', (q) => q.select('id, width, hg, cfm, rpm, main, updated_at')); } catch (e) { tgs = []; }
    await new Promise((res) => setTimeout(res, 0));   // let "Reading the figures…" show
    try { BOTC.base = botBase(botInp(tgs)); BOTC.sig = botSig(); BOTC.baseErr = ''; }
    catch (e) { BOTC.base = null; BOTC.sig = null; BOTC.baseErr = 'base'; }
    return BOTC.base;
  })();
  return BOTC.building.finally(() => { BOTC.building = null; });
}

// ---------------------------------------------------------------- one question
// His words, with any answers he gave to a question back
const botAsked = (Q) => Q.q + Q.picks.map((p) => `\n(My answer to your question back: ${p})`).join('');
// The messages of a request: the last KEEP answered questions as plain text pairs, then this question's own turns, thinking
// blocks and all, exactly as they came
function botMessages(Q, keep) {
  const i = BOTC.qs.indexOf(Q), prev = BOTC.qs.slice(0, i < 0 ? BOTC.qs.length : i).filter((x) => x.ans && typeof x.ans.text === 'string');
  const out = [];
  for (const x of keep > 0 ? prev.slice(-keep) : []) out.push({role: 'user', content: [{type: 'text', text: botAsked(x)}]}, {role: 'assistant', content: [{type: 'text', text: x.ans.text}]});
  return out.concat(Q.msgs);
}
// CQ1: this question's messages with the older tool results cut down (botTrim): every result but those of the last `last` turns.
// The turns themselves, thinking blocks and all, stay as they came; Q.msgs and the checker's log are never touched.
function botTrimmed(msgs, last, keep) {
  const at = msgs.map((m, i) => m.role === 'user' && Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_result') ? i : -1).filter((i) => i >= 0), stay = new Set(last > 0 ? at.slice(-last) : []);
  return msgs.map((m, i) => !at.includes(i) || stay.has(i) ? m : Object.assign({}, m, {content: m.content.map((b) => b.type === 'tool_result' && !b.is_error && typeof b.content === 'string' ? Object.assign({}, b, {content: botTrim(b.content, keep)}) : b)}));
}
// The request: fewer earlier questions when it would be too long, then older tool results cut down; null when even that is too long
// MB13B: a place in the words of the new menu: its page, and the card's name there
const botPlace = (p) => { const t = nbAtText({place: p.id}), i = t.lastIndexOf(', on '); return i < 0 ? [t || 'A loom\'s page', p.card] : [t.slice(i + 5), t.slice(0, i)]; };
function botBody(Q, P) {
  const context = NP_MENU ? botContext(P, botPlace) : botContext(P);
  const fit = (ms) => { const b = {op: 'turn', attempt: Q.attempt, deep: !!Q.deep, context, messages: ms}; return JSON.stringify(b).length <= BOT_REQ_MAX ? b : null; };
  for (let keep = BOT_KEEP; keep >= 0; keep--) { const b = fit(botMessages(Q, keep)); if (b) return b; }
  for (const [last, keep] of [[2, 12], [1, 5], [0, 12], [0, 3]]) { const b = fit(botTrimmed(botMessages(Q, 0), last, keep)); if (b) return b; }
  return null;
}
// The model's replies since his last typed words, as the function counts them (core.js roundsSince)
function botStepsOf(Q) {
  let i = Q.msgs.length - 1; const typed = (m) => m.role === 'user' && Array.isArray(m.content) && m.content.some((b) => b.type === 'text');
  while (i >= 0 && !typed(Q.msgs[i])) i--;
  return Q.msgs.slice(i + 1).filter((m) => m.role === 'assistant').length;
}
// The retry from his question alone, on Opus 5.5: once, when Opus did not take the earlier turns (design: BOT-1's open point)
// or a reply ended without the answer tool. The checker's reasons and the tool results so far go as text.
function botRestart(Q, why) {
  if (why) Q.why = why;
  Q.attempt = 2; Q.restarted = true;
  const res = JSON.stringify(Q.log.map((x) => ({tool: x.name, input: x.input, result: botSend(x.result)})));
  Q.msgs = [{role: 'user', content: [{type: 'text', text: `${botAsked(Q)}\n\n(An earlier attempt at this question was not shown: ${(Q.why || []).join('; ') || 'it did not end with the answer tool'}. Use the tools again as needed and end with the answer tool. The tool results so far, as text: ${res.length > 60000 ? res.slice(0, 60000) + ' …(cut)' : res})`}]}];
}
function botTok(Q, r) {
  const u = r.usage || {};
  Q.tok.in += u.input_tokens || 0; Q.tok.out += u.output_tokens || 0; Q.tok.cr += u.cache_read_input_tokens || 0; Q.tok.cw += u.cache_creation_input_tokens || 0;
}
// Call the function, run the tools it asks for, send their results, until the answer passes the checker (or the question
// ends in a state). Q.dead: New conversation was pressed meanwhile.
async function botTurn(Q) {
  const P = BOTC.base;
  for (let n = 0; n < 20; n++) {
    if (Q.dead) return;
    const body = botBody(Q, P);
    if (!body) { Q.code = 'size'; return; }
    Q.wait = true; botPaint();
    const r = await botCall(body);
    Q.wait = false;
    if (Q.dead) return;
    if (!r || !r.ok) {
      const code = (r && r.code) || 'failed';
      if (Q.attempt === 2 && !Q.restarted && code === 'failed') { botRestart(Q); continue; }
      Q.code = BOT_STATES[code] ? code : 'failed';
      return;
    }
    botTok(Q, r);
    Q.steps += 1;
    if (r.label) Q.label = r.label;
    const m = r.message && Array.isArray(r.message.content) ? r.message : {role: 'assistant', content: []};
    Q.msgs.push(m);
    const uses = m.content.filter((b) => b && b.type === 'tool_use');
    if (!uses.length) {
      if (Q.restarted) { botGiveUp(Q, ['the reply ended without the answer tool']); return; }
      botRestart(Q, ['the reply ended without the answer tool']); continue;
    }
    const before = Q.log.slice(), res = [];
    let ans = null;
    for (const u of uses) {
      if (u.name === 'answer') {
        if (!ans) ans = u; else res.push({type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'One answer a turn.'});
        continue;
      }
      const x = botRun(P, u.name, u.input, Q.log);
      Q.log.push({name: u.name, input: u.input, result: x.result});
      res.push(Object.assign({type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(botSend(x.result))}, x.is_error ? {is_error: true} : {}));
    }
    botPaint();
    if (ans) {
      // the answer is checked against what the tools had returned before it (the model had not seen this reply's others)
      const c = botCheck(ans.input, before, {P, attempt: Q.attempt});
      // what is shown is the checker's: each loom's quality written in, the visuals it can draw, the data checks it named
      if (c.ok) { Q.ans = Object.assign({}, ans.input, ans.input.ask != null ? {ask: c.ask, choices: c.choices} : {text: c.text, links: c.links, visuals: c.visuals, doubts: c.doubts, left: c.left}); Q.ansId = ans.id; Q.rest = res; Q.by = r.label || Q.label; return; }
      if (Q.attempt === 2) { botGiveUp(Q, c.why); return; }
      if (botStepsOf(Q) >= BOT_STEPS && !Q.restarted) { botRestart(Q, c.why); continue; }   // CQ1: refused at the last step: the retry starts from the question
      Q.attempt = 2; Q.why = c.why;
      res.push({type: 'tool_result', tool_use_id: ans.id, is_error: true,
        content: `The checker refused this answer, so it was not shown: ${c.why.join('; ')}. Every number must be one a tool returned in this conversation, at the rounding written; a gap goes with its reference number; a loom's brackets name a quality it ran; a change, share or rank is a field a tool returns. Call the tools again if needed, then the answer tool.`});
    }
    Q.msgs.push({role: 'user', content: res});
  }
  Q.code = 'rounds';
}
// Refused twice: "could not answer", with the places the tools touched as links (never the refused text)
function botGiveUp(Q, why) {
  Q.why = why || Q.why; Q.code = 'refused';
  const seen = new Set(), links = [];
  for (const x of Q.log) {
    const a = x.input || {}, f = a.fig || (x.name === 'compare' && a.kind === 'line' ? 'line:' : x.name === 'review' ? 'picks' : x.name === 'beams' ? 'beam_chg' : x.name === 'weft' ? 'weft_x' : null);
    if (x.name === 'tab_brief' && TB_TABS.includes(a.tab)) { const p0 = BRIEF_PLACES.find((p) => p.tab === a.tab); if (p0 && !seen.has(p0.id) && tabAllowed(a.tab)) { seen.add(p0.id); links.push({place: p0.id}); } }   // CQ5
    if (!f) continue;
    const id = x.name === 'beams' && a.about ? 'beam-hist' : bcPlaceOf(f), pl = BRIEF_PLACES.find((p) => p.id === id);
    if (pl && !pl.page && !seen.has(id) && tabAllowed(pl.tab)) { seen.add(id); links.push({place: id}); }
  }
  Q.giveUp = links.slice(0, 4);
}
// Ask: a new question from the box (or from the search's "Ask the data" line: always a new one)
async function botAsk(text, isNew) {
  const q = String(text || '').trim();
  if (!q || BOTC.qs.some((x) => x.busy)) return;
  const L = BOTC.qs[BOTC.qs.length - 1];
  if (!isNew && L && L.ans && L.ans.ask != null) {   // a question back is waiting: what he types is his answer to it
    BOTC.draft = ''; BOTC.off = false;
    { const b = $('#botq'); if (b) b.value = ''; }
    return botPick(L, q);
  }
  const Q = {q, deep: !!BOTC.deep, picks: [], msgs: [{role: 'user', content: [{type: 'text', text: q}]}], log: [], attempt: 1, restarted: false, steps: 0,
    tok: {in: 0, out: 0, cr: 0, cw: 0}, label: '', by: '', why: [], ans: null, ansId: null, rest: [], code: null, giveUp: null, busy: true, wait: false, dead: false};
  BOTC.qs.push(Q); BOTC.draft = ''; BOTC.off = false;
  { const b = $('#botq'); if (b) b.value = ''; }
  botScroll(BOTC.qs.length - 1);
  botPaint();
  await botRun1(Q);
}
// His answer to a question back: the answer tool's result, then his words, as the same question's next turn
async function botPick(Q, choice) {
  if (Q.busy || !Q.ans || Q.ans.ask == null) return;
  Q.picks.push(choice);
  Q.msgs.push({role: 'user', content: (Q.rest || []).concat([{type: 'tool_result', tool_use_id: Q.ansId, content: 'Shown to him as a question back; his answer follows.'}, {type: 'text', text: choice}])});
  Q.ans = null; Q.ansId = null; Q.rest = []; Q.attempt = 1; Q.restarted = false; Q.code = null; Q.busy = true;
  botScroll(BOTC.qs.indexOf(Q));
  botPaint();
  await botRun1(Q);
}
async function botRun1(Q) {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { Q.code = 'offline'; return; }
    await botEnsureBase();
    if (Q.dead) return;
    if (!BOTC.base) { Q.code = 'base'; return; }
    await botTurn(Q);
  } catch (e) { Q.code = 'failed'; }
  finally {
    Q.busy = false; Q.wait = false;
    if (Q.code === 'offline' && !Q.dead && !BOTC.draft && !Q.steps && !Q.picks.length) { BOTC.draft = Q.q; BOTC.qs = BOTC.qs.filter((x) => x !== Q); BOTC.off = true; }   // the question stays in the box
    if (!Q.dead) { botScroll(BOTC.qs.indexOf(Q)); botPaint(); }
  }
}
function botNew() {
  for (const x of BOTC.qs) x.dead = true;
  BOTC.qs = []; BOTC.off = false;
  botPaint();
}
// From the search box: open Ask with the question sent
function botFromSearch(q) {
  if (!tabAllowed('bot')) return;
  if (TAB !== 'bot') setTab('bot');
  botAsk(q, true);
}
// The search's extra line for the Admin: a question of three words or more (nav.js navFinder)
function botAskLine(q) {
  if (typeof tabAllowed !== 'function' || !tabAllowed('bot')) return null;
  const t = String(q || '').trim();
  if (t.split(/\s+/).filter(Boolean).length < 3) return null;
  return {k: 'Ask', label: `Ask the data: “${t.length > 120 ? t.slice(0, 120) + '…' : t}” ›`, sub: 'answered from the app\'s figures (Admin only)', ask: t};
}

// ---------------------------------------------------------------- the page
const botScroll = (i) => { BOTC.scrollTo = i; BOTC.scrollUntil = Date.now() + 2500; };
// An answer's text: short paragraphs, or lines starting "- " as a list; **bold** as bold
function botText(t) {
  const inl = (s) => String(s).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((x) => /^\*\*[^*]+\*\*$/.test(x) ? el('b', {text: x.slice(2, -2)}) : x);
  const out = [];
  for (const blk of String(t || '').split(/\n\s*\n/)) {
    const ls = blk.split('\n').map((x) => x.trim()).filter(Boolean);
    let ul = null;
    for (const l of ls) {
      if (/^[-•] /.test(l)) { if (!ul) out.push(ul = el('ul', {class: 'botul'})); ul.append(el('li', {}, inl(l.slice(2)))); }
      else { ul = null; out.push(el('p', {}, inl(l))); }
    }
  }
  return out;
}
// A link from an answer: a visit to its card (brOpen, from 'bot'); a tab not open to him now says so
function botLink(k, i) {
  const pl = BRIEF_PLACES.find((x) => x.id === (k && k.place));
  if (!pl) return null;
  if (!pl.page && !tabAllowed(pl.tab)) return el('span', {class: 'note botoff', text: `${brLinkText(k)}: not shown now (it shows once the realisation analysis is switched on).`});
  return el('button', {type: 'button', class: 'link bropen botgo', onclick: () => { BOTC.back = i; brOpen(k, 'bot'); }}, 'Open ', brLinkText(k), ' ›');
}
// BM1: a data check that touches a figure used, in its own words, its looms with their quality, and its next step
function botDoubtLine(c) {
  const what = loomsQText(String(c.what || ''), c.from, c.to).replace(/[.\s]+$/, ''), iss = !c.next || /Data issues/.test(c.next), nx = String(c.next || '').replace(/[.\s]+$/, '');
  return el('p', {class: 'note botdoubt'}, `Data doubt${c.name ? ` (${c.name})` : ''}: ${what}. Next: ${iss ? 'see ' : nx + '.'}`, iss ? el('button', {type: 'button', class: 'link', text: 'Data issues ›', onclick: () => brView('issues')}) : null);
}
// ---------------------------------------------------------------- BM1: the charts and tables of an answer
// botVisual (bot_calc.js) works every value; here they are drawn with the app's own helpers, as the brief's evidence charts: no
// Sorting basis, no period bar. A day or a level with no figure is a gap or "no figure", never 0.
function botVisDraw(v, id) {
  const P = BOTC.base; let d;
  try { d = P ? botVisual(P, v) : null; } catch (e) { d = null; }
  if (!d) return el('p', {class: 'note botleft', text: 'This chart could not be drawn on the data now loaded. Next: ask again.'});
  const F = d.fig ? botFigDef(P, d.fig) : null, box = el('div', {class: 'botvis', 'data-vis': d.kind}, el('h4', {text: d.title}));
  const rs = F && F.unit.startsWith('₹'), fmt = (x) => rs ? botShow(F, x).replace(/ a loom a day$| a day$/, '') : fwN(x, F.dp) + (F.unit === '%' || F.unit.startsWith('% of') ? '%' : ''), ax = F ? `${F.name}, ${F.unit.split(' (')[0]}` : '',
    say = (x) => F && F.unit === BK_TB && x > BK_XMAX ? `over ${BK_XMAX}` : fmt(x);   // MB5 (29): a printed multiple, as on the screens and in the brief; the axis keeps its numbers
  const gone = (R) => { const g = R.filter((r) => r.v == null); return g.length ? el('p', {class: 'note', text: `No figure: ${g.map((r) => r.name).join(', ')}. ${g[0].why || ''} Next: ${g[0].next || 'ask about days with a figure.'}`}) : null; };
  if (d.kind === 'line') {
    const cc = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)'];
    const series = d.series.map((s, i) => ({name: s.name, key: 's' + i, vals: s.vals, color: cc[i]})).concat(d.ref ? [{name: d.ref.name, key: 'ref', vals: d.ref.vals, color: 'var(--muted)'}] : []);
    box.append(lineChart({id, dates: d.dates, series, fmt: say, ...(d.series.some((s) => s.nb) ? {tips: d.dates.map((x, i) => dfmt(x) + (d.series.length === 1 ? bcBrkTxt(d.series[0].nb[i], (d.series[0].rate || [])[i]) : ` (breaks: ${d.series.map((s) => `${s.name} ${bcOk(s.nb[i]) ? botN(s.nb[i]) : '—'}`).join(', ')})`))} : {}), aria: `${d.title}: ${d.series.map((s) => s.name).join(', ')}`, noread: true, breaks: true}));
    if (d.series.length === 1 && !d.ref) box.append(el('p', {class: 'note', text: d.series[0].name}));
    if (d.ref_why) box.append(el('p', {class: 'note', text: `${d.ref_why.why} Next: ${d.ref_why.next}`}));
    const miss = d.series.reduce((a, s) => a + s.vals.filter((x) => x == null).length, 0);
    if (miss) box.append(el('p', {class: 'note', text: 'A break in a line is a day with no figure. Next: ask about that day for its reason.'}));
  } else if (d.kind === 'bars') {
    const R = d.rows.filter((r) => r.v != null), rows = R.map((r) => ({label: r.name, v: r.v, val: r.v, text: say(r.v) + ((m) => m ? ` · ${m[1]}` : '')(/ \(([\d,]+ breaks?)(?:, [\d,.]+ per 100k)?\)$/.exec(r.shown || '')), title: `${r.name}: ${r.shown}`}));   // Divyam, 30 Dec 2026: a break rate with its number of breaks
    box.append((R.some((r) => r.v < 0) ? signedBars0 : hbars0)(rows, {fmt, aria: d.title, axis: ax, labelW: 220, labelShare: 0.52}));
    const g = gone(d.rows); if (g) box.append(g);
  } else if (d.kind === 'target') {
    const R = d.rows.filter((r) => r.v != null), tg = d.ref === 'Target';
    const rows = R.map((r) => ({label: r.name, v: r.v, val: r.v, [tg ? 'dia' : 'tick']: r.ref, text: `${fmt(r.v)}${r.ref != null ? ` / ${fmt(r.ref)}` : ''}`, title: `${r.name}: ${r.shown}${r.ref != null ? ` against a ${d.ref.toLowerCase()} of ${r.ref_shown}, ${r.gap_shown}` : `, no ${d.ref.toLowerCase()}`}`}));
    box.append((tg ? signedBars0 : hbars0)(rows, {fmt, aria: d.title, axis: 'Effective RPM', labelW: 220, labelShare: 0.44, wideText: true}),
      el('p', {class: 'note', text: `${tg ? '◇ = the target effective RPM' : '| = the benchmark effective RPM'}; the figures read actual / ${d.ref.toLowerCase()}, on the loom-days that have both.`}));
    const un = R.filter((r) => r.ref == null); if (un.length) box.append(el('p', {class: 'note', text: `${un.map((r) => r.why).join(' ')} Next: ${un[0].next}`}));
    const g = gone(d.rows); if (g) box.append(g);
  } else {
    const num = d.cols.map((_, i) => i + 1);
    box.append(el('div', {class: 'botscroll'}, table(['', ...d.cols], d.rows.map((r) => [r.name, ...r.cells.map((c) => c.v == null ? el('span', {class: 'note', text: 'no figure', title: c.why || null}) : c.shown.replace(/ (RPM|CFM|kgf\/cm²|ft³|paise per folded pick|paise|lakh|a loom a day|a day|per 100k machine picks|loom-h a day|looms|metres a day)(?=$| \([\d,]+ breaks?(?:, [\d,.]+ per 100k)?\)$)/, ''))]), num)));
    const w = [...new Set(d.rows.flatMap((r) => r.cells.filter((c) => c.v == null && c.why).map((c) => c.why)))];
    if (w.length) box.append(el('p', {class: 'note', text: `${w.slice(0, 3).join(' ')} Next: set or ask for what is missing, or pick days with a figure.`}));
  }
  return box;
}
const botN = (n) => Math.round(n).toLocaleString('en-IN');
function botMeta(Q, head) {
  const n = Q.steps, t = Q.tok;
  return el('p', {class: 'note botmeta'}, `${head || 'Figures checked against the app'} · ${n} tool step${n === 1 ? '' : 's'} · ${Q.by || Q.label || 'Sonnet'}`,
    ` · ${botN(t.in + t.cr + t.cw)} tokens in${t.cr ? ` (${botN(t.cr)} from the cache)` : ''}, ${botN(t.out)} out`);
}
// One question and its answer card (design section 7)
function botAnswerCard(Q, i, last) {
  const kids = [el('p', {class: 'botq', 'data-asis': ''}, el('span', {class: 'botwho', text: 'You'}), Q.q)];
  for (const p of Q.picks) kids.push(el('p', {class: 'botq botpick'}, el('span', {class: 'botwho', text: 'You'}), p));
  const a = el('div', {class: 'bota'});
  if (Q.busy) {
    const t = BOTC.building && !Q.steps ? 'Reading the figures… Next: nothing; the answer starts when they are in.'
      : Q.wait ? (Q.steps ? `Working: ${Q.steps} tool step${Q.steps === 1 ? '' : 's'} so far${Q.attempt === 2 ? ', checking again on Opus' : ''}…` : `Asking ${Q.deep || Q.attempt === 2 ? 'Opus' : 'Sonnet'}…`) : 'Running the tools on the app\'s figures…';
    a.append(el('p', {class: 'note botwait', role: 'status', text: t}));
  } else if (Q.ans && Q.ans.ask != null) {
    a.append(el('p', {class: 'botaskback', text: Q.ans.ask}));
    const ch = Array.isArray(Q.ans.choices) ? Q.ans.choices : [];
    if (last && ch.length) a.append(el('div', {class: 'botchoices'}, ch.map((c) => el('button', {type: 'button', class: 'chip', text: c, onclick: () => botPick(Q, c)}))));
    else if (last) a.append(el('p', {class: 'note', text: 'Next: type your answer in the box below.'}));
    a.append(botMeta(Q, 'Asked back'));
  } else if (Q.ans) {
    a.append(...botText(Q.ans.text));
    (Q.ans.visuals || []).forEach((v, n) => { const g = botVisDraw(v, `bot:${i}:${n}`); if (g) a.append(g); });
    for (const w of Q.ans.left || []) a.append(el('p', {class: 'note botleft', text: w}));
    const L = (Q.ans.links || []).map((k) => botLink(k, i)).filter(Boolean);
    if (L.length) a.append(el('div', {class: 'botlinks'}, L));
    a.append(botMeta(Q));
    if (Q.ans.doubts && Q.ans.doubts.length) for (const c of Q.ans.doubts) a.append(botDoubtLine(c));
    else if (Q.ans.doubt) a.append(el('p', {class: 'note botdoubt'}, 'Data doubt: a data check touches these figures. Next: see ',
      el('button', {type: 'button', class: 'link', text: 'Data issues ›', onclick: () => brView('issues')})));
  } else if (Q.code === 'refused') {
    a.append(el('p', {class: 'botstate', text: BOT_REFUSED}));
    const L = (Q.giveUp || []).map((k) => botLink(k, i)).filter(Boolean);
    if (L.length) a.append(el('div', {class: 'botlinks'}, L));
    a.append(el('p', {class: 'note', text: BOT_REFUSED_NEXT}));
    if (Q.steps) a.append(botMeta(Q, 'Not shown'));
  } else if (Q.code) {
    a.append(el('p', {class: 'botstate', role: 'status', text: BOT_STATES[Q.code] || BOT_STATES.failed}));
    if (Q.steps) a.append(botMeta(Q, 'Stopped'));
  }
  return el('div', {class: 'botturn', id: 'botq-' + i}, ...kids, a);
}
// The line under the heading: the function's state from the status call (or the figures that could not be read)
function botStates() {
  const st = BOTC.st;
  if (BOTC.off && !BOTC.qs.some((x) => x.busy)) return el('p', {class: 'botstate', role: 'status', text: BOT_STATES.offline});
  if (BOTC.baseErr) return el('p', {class: 'botstate', role: 'status', text: BOT_STATES.base});
  if (st === 'asking' || !st) return el('p', {class: 'note', role: 'status', text: 'Checking the ask function…'});
  if (st.ok && !st.key) return el('p', {class: 'botstate', role: 'status', text: BOT_STATES.no_key});
  if (!st.ok) return el('p', {class: 'botstate', role: 'status', text: BOT_STATES[st.code] || BOT_STATES.failed});
  return null;
}
function botConv() {
  const qs = BOTC.qs;
  if (!qs.length) return [el('p', {class: 'note botempty', text: 'Ask about the plant\'s own figures, for example "what was my pick production on 1st November", "give me a performance review for a quality over the past 2 weeks" or "a cost head whose costs have increased significantly within the past few days". Each answer points to the cards it used, with their filters set.'})];
  return qs.map((Q, i) => botAnswerCard(Q, i, i === qs.length - 1));
}
// Redraw the conversation and the state line in place (the box keeps its focus and what is typed)
function botPaint() {
  if (TAB !== 'bot') return;
  const conv = $('#botconv'), st = $('#botst'), go = $('#botgo');
  if (!conv) return;
  conv.replaceChildren(...botConv());
  if (st) { const s = botStates(); st.replaceChildren(...(s ? [s] : [])); }
  if (go) go.disabled = BOTC.qs.some((x) => x.busy);
  const b = $('#botq'); if (b && b.value !== BOTC.draft && document.activeElement !== b) b.value = BOTC.draft;
  botScrollNow();
}
function botScrollNow() {
  if (BOTC.scrollTo == null || Date.now() > BOTC.scrollUntil) return;
  const i = BOTC.scrollTo;
  requestAnimationFrame(() => { const c = document.getElementById('botq-' + i); if (c && c.scrollIntoView) c.scrollIntoView({block: 'start', behavior: 'auto'}); });
}
function pageBot() {
  const s = el('section', {class: 'page', id: 'bot'});
  if (!(typeof fxIsAdmin === 'function' && fxIsAdmin())) { s.append(el('p', {class: 'note', text: 'This screen is the Admin\'s only. Next: open Today.'})); return s; }
  const had = document.activeElement && document.activeElement.id === 'botq';
  if (BOTC.back != null) { botScroll(BOTC.back); BOTC.back = null; }   // Back to the answer: to the card the link was on
  s.append(el('h2', {text: 'Ask the data'}),
    el('p', {class: 'lead botlead', text: 'Admin only · answers from the app\'s figures, costs on Actual · a link opens the card as a visit and changes no saved choice'}),
    el('div', {id: 'botst'}), el('div', {id: 'botconv', class: 'botconv'}));
  const box = el('textarea', {id: 'botq', rows: 2, maxlength: 600, 'aria-label': 'Your question', placeholder: 'Ask about the plant\'s figures…',
    oninput: (e) => { BOTC.draft = e.target.value; },
    onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); botAsk(box.value); } }});
  box.value = BOTC.draft;
  const deep = el('input', {type: 'checkbox', id: 'botdeep', onchange: (e) => { BOTC.deep = !!e.target.checked; }});
  deep.checked = !!BOTC.deep;
  s.append(el('form', {class: 'botbox', onsubmit: (e) => { e.preventDefault(); botAsk(box.value); }}, box,
    el('div', {class: 'botrow'},
      el('label', {class: 'botdeep', for: 'botdeep'}, deep, el('span', {text: 'Deeper answer (Opus)'})),
      el('span', {class: 'botbtns'},
        el('button', {type: 'button', class: 'ghost', text: 'New conversation', onclick: () => { botNew(); const b = $('#botq'); if (b) b.focus(); }}),
        el('button', {type: 'submit', class: 'primary', id: 'botgo', text: 'Ask'})))));
  requestAnimationFrame(() => {
    if (TAB !== 'bot') return;
    botPaint();
    if (had) { const b = $('#botq'); if (b) { b.focus(); const n = b.value.length; b.setSelectionRange(n, n); } }
  });
  botStatus();
  botEnsureBase().then(() => botPaint());
  return s;
}
