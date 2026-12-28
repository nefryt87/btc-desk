// desk-main.js: the main page. Order: price, what to do, position, next trade, other setups, calendar, chart, levels, the rest.
// Every live number comes from plan-engine.js, nas-engine.js or signal-engine.js. The test results come from research/.
(function () {
  'use strict';
  const D = 864e5, H = 3600e3, NAME = {XYZ100: 'Nasdaq', BTC: 'BTC'}, $ = (id) => document.getElementById(id);
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; kids.forEach((k) => { if (k != null) e.append(k); }); return e; };
  const n0 = d3.format(',.0f'), num = (v) => (v == null || !isFinite(v) ? '—' : n0(v)), usd = (v) => (v == null || !isFinite(v) ? '—' : '$' + n0(v)), pc = (v, d) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d == null ? 1 : d) + '%';
  const CT = (t, o) => new Date(t).toLocaleString('en-US', Object.assign({timeZone: 'America/Chicago'}, o)), clock = (t) => CT(t, {hour: 'numeric', minute: '2-digit'}).replace(':00', ''), ctDay = (t) => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/Chicago'});
  const dd = (s, o) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', Object.assign({timeZone: 'UTC', month: 'short', day: 'numeric'}, o)), when = (t) => (ctDay(t) === ctDay(Date.now()) ? '' : CT(t, {weekday: 'short'}) + ' ') + clock(t);
  const get = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : null; }, failed = (...ids) => ids.find((i) => dash.data(i).status === 'error');
  const plan = () => get('plan_now'), nas = () => get('nas_now'), acct = () => get('hl_account') || [], equity = () => { const r = acct().find((x) => x.kind === 'equity'); return r ? r.value : 0; }, held = () => acct().filter((x) => x.kind === 'position'), coin = (c) => c.replace('xyz:', '');
  const left = (t) => { const s = Math.max(0, t - Date.now()), d = Math.floor(s / D), q = Math.floor(s % D / H), m = Math.floor(s % H / 60e3); return d ? d + 'd ' + q + 'h' : q ? q + 'h ' + m + 'm' : m + 'm'; };
  const count = (t) => { const e = el('span', 'big acc', left(t)); e.dataset.at = t; return e; };
  const wait = (box, what, ...ids) => { const bad = failed(...ids); if (!box.children.length || bad) box.replaceChildren(el('p', 'mut', bad ? 'Couldn\u2019t load ' + what + '. Trying again.' : 'Loading ' + what + '…')); };

  // ---------- is the feed alive? ----------
  const age = () => (Live.at ? (Date.now() - Live.at) / 1000 : null), lost = () => { const a = age(), m = dash.data('market'), q = dash.data('hl_account'); return (a != null && a > 45) || [m, q].some((x) => x.status === 'ok' && x.at && Date.now() - x.at > 6 * 60e3); };
  let wasLost = false;
  function beat() {
    const a = age(), L = lost(), b = $('beat'); $('price').classList.toggle('lost', L);
    b.replaceChildren(...(a == null ? ['Connecting…'] : L ? [el('b', null, '○ Not live, reconnecting')] : [el('b', null, '● Live'), ', updated ' + Math.round(a) + 's ago'])); $('clock').textContent = CT(Date.now(), {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' CT';
    document.querySelectorAll('[data-at]').forEach((e) => { e.textContent = left(+e.dataset.at); });
    if (L !== wasLost) { wasLost = L; all(); }
    const s = $('site-stamp'), w = $('stale'), old = s.classList.contains('stale'); w.hidden = !old; if (old) w.textContent = s.textContent;
  }
  function px() {
    ['XYZ100', 'BTC'].forEach((k) => { const v = Live.px[k], m = get('market'), o = m && m[0][k].open24; if (!v) return; $('px-' + k).textContent = num(v); if (o) { const g = (v / o - 1) * 100, c = $('ch-' + k); c.textContent = (g >= 0 ? '▲ ' : '▼ ') + Math.abs(g).toFixed(1) + '% in 24h'; c.className = 'k ' + (g >= 0 ? 'up' : 'dn'); } });
  }
  Live.on(px); dash.onData(px); setInterval(beat, 1000);

  // ---------- which trade is next ----------
  // one list for the plan trades and the tested setups, sorted by how close each is to triggering
  function queue() {
    const p = plan(), n = nas(), E = equity(), out = []; if (!p) return out; const pxN = p.market.XYZ100.px;
    p.trades.filter((t) => !t.paper && ['go', 'blocked', 'wait', 'later'].indexOf(t.state) >= 0).forEach((t) => { const w = t.watch, s = t.setup; out.push({plan: t, name: t.name, mk: t.market, go: t.state === 'go', blocked: t.state === 'blocked', days: t.state === 'go' ? -2 : t.state === 'blocked' ? -1 : 0.01, need: t.need, entry: s.entry, stop: s.stop, size: s.size, unit: t.unit, risk: s.risk, pct: t.risk_pct, exit: CT(t.ends, {month: 'short', day: 'numeric'}) + ' close' + (t.kill_below ? ', or a daily close under ' + num(t.kill_below) : ''), ev: t.evidence, watch: w}); });
    if (n) n.setups.filter((s) => s.state !== 'in').forEach((s) => { const risk = E * s.risk / 100; out.push({setup: s, name: s.name, mk: 'XYZ100', go: s.state === 'signal', days: s.state === 'signal' ? -2 : s.days, need: s.need.replace(' CT', ''), entry: s.entry, stop: s.stop, size: s.entry > s.stop ? risk / (s.entry - s.stop) : 0, unit: 'units', risk: risk, pct: s.risk, exit: {SNAP: 'Close above the 5-day average, or 10 sessions', DOWN3: 'Close above the 5-day average, or 10 sessions', MONTH: 'Close of the third session after'}[s.id], ev: {grade: s.grade, text: s.ev}, at: s.id === 'MONTH' ? NasEngine.hours(s.date).close : n.session.closes,
      away: s.state === 'signal' ? 'Triggered' : s.would && s.id !== 'MONTH' ? 'Would trigger' : s.id === 'MONTH' ? (s.days < 1 ? 'Today' : left(Date.now() + s.days * D)) : s.id === 'DOWN3' ? s.lower + (s.lower === 1 ? ' close' : ' closes') : Math.abs(s.away).toFixed(1) + '% away'}); });
    return out.sort((a, b) => a.days - b.days || (b.plan ? 1 : 0) - (a.plan ? 1 : 0));
  }
  const nasHeld = () => held().find((p) => coin(p.coin) === 'XYZ100');
  function trigger(q) {   // the sentence that says what has to happen
    const w = q.watch, P = Live.px[q.mk] || (plan() && plan().market[q.mk].px); if (!w) return [q.need + '.'];
    const g = w.below == null ? null : P - w.below, a = ['Buy ' + NAME[q.mk] + ' if the ', el('strong', null, when(w.at)), ' candle closes '].concat(w.below == null ? ['lower than the day before'] : ['under ', el('strong', null, usd(w.below)), g < 0 ? ' (' + usd(-g) + ' under it now)' : ' (' + usd(g) + ' to go)']);
    return a.concat(w.armed ? [', or sooner on a pullback to ', el('strong', null, usd(w.pull)), '.'] : ['.']);
  }

  // ---------- 1. verdict ----------
  const LIMITS = ['Today', 'This week', 'Account floor', 'Leverage', 'Risk per trade'];
  const allowed = (g) => g.value === 'not in the plan' && /^XYZ100 long/.test(g.label) && nas() && nas().setups.some((s) => s.state !== 'wait');   // a tested setup is running
  const broken = () => { const p = plan(); return p ? p.guard.filter((g) => !g.ok && !allowed(g)) : []; }, stopped = () => broken().filter((g) => LIMITS.indexOf(g.label) >= 0);
  function pnl() { const r = acct().find((x) => x.kind === 'pnl') || {day: 0, week: 0}, E = equity(), R = get('plan_rules'), L = R ? R[0].limits : null; return {day: Math.max(0, -r.day), week: Math.max(0, -r.week), dl: L ? E * L.day_loss_pct / 100 : 0, wl: L ? E * L.week_loss_pct / 100 : 0}; }
  dash.draw('d-stand', (box) => {
    const s = lost() ? [] : stopped(); if (!s.length) { box.className = ''; box.replaceChildren(); return; } const m = pnl(), has = (l) => s.some((g) => g.label === l), t = [];
    if (has('This week')) t.push('You\u2019ve lost ' + usd(m.week) + ' this week. Your limit is ' + usd(m.wl) + '. No new trades until Monday.'); else if (has('Today')) t.push('You\u2019ve lost ' + usd(m.day) + ' today. Your limit is ' + usd(m.dl) + '. No new trades until midnight CT.');
    s.filter((g) => ['Today', 'This week'].indexOf(g.label) < 0).forEach((g) => t.push(g.label + ' is ' + g.value + '. ' + (g.note ? g.note + '.' : ''))); box.className = 'stand'; box.replaceChildren(el('h1', null, 'Stand down'), ...t.map((x) => el('p', null, x)));
  });
  dash.draw('d-now', (box) => {
    const sec = $('now'), p = plan(), put = (a, ...b) => box.replaceChildren(el('h1', null, a), ...b.map((x) => el('p', null, ...[].concat(x)))); sec.className = 'verdict';
    if (lost()) { put('Prices have stopped', 'Don\u2019t trade from this page until it says Live. Last price came in at ' + clock(Live.at || Date.now()) + ' CT.'); const r = el('button', null, 'Try again'), a = el('a', null, 'Open Hyperliquid'); r.type = 'button'; r.onclick = () => location.reload(); a.href = 'https://app.hyperliquid.xyz/trade'; box.append(el('div', 'act', r, a)); return; }
    if (!p) { const bad = failed('market', 'hl_account', 'plan_rules', 'valuation', 'plan_now'); if (bad) put(bad === 'hl_account' ? 'Can\u2019t read your account' : 'Can\u2019t load live data', 'Don\u2019t trade from this page yet. It\u2019s trying again.'); return; }
    if (stopped().length) { put('No new trades', 'A limit has been hit. See the top of the page.'); return; }
    const fix = broken(), q = queue(), go = q.find((x) => x.go), open = p.trades.find((t) => t.state === 'open'), pos = held(), run = nas() && nas().setups.find((s) => s.state === 'in');
    if (fix.length) { const s = fix.find((g) => g.label === 'Stops'), x = fix[0]; if (s) { const t = p.trades.find((x) => x.state === 'open'); put('Place your stop now', 'Stop ' + s.value.replace('XYZ100', 'your Nasdaq position') + '.' + (t ? ' The plan\u2019s stop at this price is ' + usd(t.setup.stop) + '.' : '')); } else if (/exit rule/.test(x.value)) put('Close your trade', x.note + '.'); else put('Fix this first', x.label + ': ' + x.value + '. ' + x.note + '.'); return; }
    if (go && !(go.mk === 'XYZ100' && nasHeld())) { sec.className = 'verdict go'; put('Trade: buy ' + NAME[go.mk] + ' now', ['Buy ', el('strong', null, go.size.toFixed(4) + ' ' + go.unit), ' at about ' + usd(go.entry) + ', with the stop at ', el('strong', null, usd(go.stop)), ' in the same ticket. Risk ' + usd(go.risk) + '.'], go.name + '. ' + go.ev.grade + '.'); return; }
    if (pos.length) { put('Hold. Leave it alone', 'Your stop is in place. ' + (open ? open.exit : run ? run.need + '.' : '')); return; }
    const w = q[0]; if (!w) { put('Nothing to trade', 'No setup is close and no plan trade is open.'); return; }
    if (w.blocked) { put('Wait. Don\u2019t enter yet', w.need + '.'); return; }
    put('Wait. No trade yet', trigger(w));
  });

  // ---------- 2. position and limits ----------
  const kv = (rows) => { const d = el('dl', 'kv'); rows.forEach((r) => { if (r) d.append(el('dt', null, r[0]), el('dd', r[2] || '', r[1])); }); return d; };
  dash.draw('d-pos', (box) => {
    const A = get('hl_account'); if (!A) { wait(box, 'your account', 'hl_account'); return; } const P = held(), m = pnl(), E = equity(), out = [];
    out.push(el('div', 'row', el('h2', null, 'My position'), P.length ? null : el('span', null, 'None open')));
    P.forEach((q) => { const k = coin(q.coin), v = (Live.px[k] || Math.abs(q.value / q.size)), g = (v - q.entry) * q.size, t = plan() && plan().trades.find((x) => x.state === 'open' && x.market === k);
      out.push(el('div', 'pos', el('div', 'row', el('b', null, (NAME[k] || k) + (q.size > 0 ? ' long, ' : ' short, ') + Math.abs(q.size)), el('span', 'big ' + (g >= 0 ? 'up' : 'dn'), (g >= 0 ? '+' : '−') + usd(Math.abs(g)))),
        kv([['Entry', num(q.entry)], ['Stop on Hyperliquid', q.has_stop ? num(q.stop_px) + ', covers full size' : q.stop_cover ? 'Covers only ' + Math.round(q.stop_cover * 100) + '%' : 'NONE', 's' + (q.has_stop ? '' : ' dn')], q.stop_loss ? ['Loss if stopped', '−' + usd(q.stop_loss)] : null, ['Leverage', (Math.abs(q.size) * v / E).toFixed(1) + 'x of 3x'], ['Liquidation', q.liq ? num(q.liq) : '—'], t ? ['Exit', t.exit] : null]))); });
    const bar = (l, v, x) => { const i = el('i'); i.style.width = Math.min(100, x ? v / x * 100 : 0) + '%'; return el('div', null, el('div', 'k', l), el('div', null, usd(v) + ' of ' + usd(x)), el('div', 'meter', i)); };
    out.push(el('div', 'lim', bar('Lost today', m.day, m.dl), bar('Lost this week', m.week, m.wl))); box.replaceChildren(...out);
  });

  // ---------- 3. next trade ----------
  dash.draw('d-next', (box) => {
    const p = plan(); if (lost()) { box.replaceChildren(el('h2', null, 'Next trade'), el('p', 'mut', 'Entry, stop and size are hidden until prices are live again.')); return; } if (!p) { wait(box, 'the next trade', 'plan_now'); return; }
    if (stopped().length) { box.replaceChildren(el('h2', null, 'Trades are hidden'), el('p', 'mut', 'Setups that trigger before the limit resets are skipped, not saved for later.')); return; }
    const q = queue()[0]; if (!q) { box.replaceChildren(el('h2', null, 'Next trade'), el('p', 'mut', 'Nothing is close.')); return; }
    if (q.mk === 'XYZ100' && nasHeld()) { box.replaceChildren(el('h2', null, 'Next trade'), el('p', 'mut', 'Nasdaq setups are paused while your Nasdaq position is open.')); return; }
    const w = q.watch, at = w ? w.at : q.at, W = q.go || q.blocked, trig = w ? (w.below == null ? when(at) + ' close lower than the day before' : when(at) + ' close under ' + num(w.below)) : q.need;
    box.replaceChildren(el('h2', null, 'Next trade: ' + q.name), W ? '' : el('div', 'row', el('span', 'mut', (w ? 'Daily candle closes in' : 'Deciding close in')), count(at)),
      kv([['Trigger', W ? 'Met' : trig], w && !W ? ['Or', w.armed ? 'Pullback to ' + num(w.pull) + ' (weekly VWAP)' : 'Weekly VWAP pullback, after an hourly close over ' + num(w.arm)] : null, w && w.below != null && !W ? ['Distance', (() => { const g = (w.below / p.market[q.mk].px - 1) * 100; return g > 0 ? 'Under it by ' + Math.abs(g).toFixed(2) + '%' : Math.abs(g).toFixed(2) + '% to go'; })()] : null, ['Market entry', 'About ' + num(q.entry)], ['Stop', num(q.stop) + ' (' + ((1 - q.stop / q.entry) * 100).toFixed(1) + '% below)', 's'], ['Size', q.size ? q.size.toFixed(4) + ' ' + q.unit + ' (' + usd(q.size * q.entry) + ')' : '—', 's'], ['Dollars at risk', usd(q.risk) + ' (' + q.pct + '%)', 's'], ['Exit', q.exit]]),
      W ? '' : el('p', 'k gap', 'Entry, stop and size move with price until it triggers.'), el('p', 'note', el('strong', null, q.ev.grade + '. '), q.ev.text));
  });

  // ---------- 4. other setups ----------
  dash.draw('d-setups', (box) => {
    const p = plan(), n = nas(); if (!p || !n) { wait(box, 'setups', 'plan_now', 'nas_now'); return; } const on = !!nasHeld(), out = [], li = (a, b, c, d) => out.push(el('div', 'li', el('div', null, a), el('div', null, b), el('div', null, c), el('div', null, d)));
    out.push(el('p', 'mut', on ? 'Nasdaq setups are paused while your Nasdaq position is open.' : 'Hold one Nasdaq position at a time.'));
    queue().slice(1).forEach((q) => li(q.name, on ? 'Paused' : q.plan ? 'Plan trade' : q.away, q.need, q.ev.grade.split(',')[0]));
    n.setups.filter((s) => s.state === 'in').forEach((s) => li(s.name, pc(s.open_pct), s.need + '. If you missed it, don\u2019t chase', 'Running'));
    p.trades.filter((t) => t.paper && t.state !== 'done').forEach((t) => li(t.name, t.state === 'wait' ? left(t.starts) : t.state === 'off' ? 'Skipped' : '', t.state === 'wait' ? t.entry_label + ', if above the weekly VWAP' : t.need, 'Paper only'));
    const K = get('daily3'); if (K) { const B = K.map((r) => ({c: r.coin, x: SignalEngine.breakout(r.k, Date.now(), r.coin === 'BTC' && Live.px.BTC || r.k[r.k.length - 1].c)})).filter((r) => r.x), b = B.find((r) => r.c === 'BTC'), run = B.filter((r) => r.x.state !== 'wait');
      if (b) li('20-day breakout', run.length ? run.map((r) => r.c).join(', ') + ' running' : b.x.away.toFixed(1) + '% away', 'Daily close above: ' + B.filter((r) => r.x.state === 'wait').map((r) => r.c + ' ' + num(r.x.trigger)).join(', '), 'Paper only'); }
    box.replaceChildren(...out);
  });

  // ---------- 5. calendar ----------
  let CAL = 'BTC', openDay = null, page = 0; const iso = (t) => new Date(t).toISOString().slice(0, 10), add = (s, n) => iso(Date.parse(s) + n * D);
  const cal = () => { const c = get('cal'); return c ? c.find((r) => r.market === CAL) : null; }, today = () => (CAL === 'BTC' ? iso(Date.now()) : ctDay(Date.now())), shut = (s) => CAL === 'NAS' && !NasEngine.isSession(s);
  const events = () => { const o = {}; (get('events') || []).forEach((e) => { o[e.date] = e.event; }); return o; }, short = (e) => e.replace(/ \((?:Nov|Dec|Jan|Feb)\)/g, '').replace(/US markets closed; CME.*/, 'US markets closed').replace(/New Year holiday, /, '').replace(/ ?\+ press conference/, '').replace(/(\d+):(\d\d) ([ap])m CT/i, (m, a, b, c) => (b === '00' ? a : a + ':' + b) + ' ' + c.toUpperCase() + 'M').replace('Monthly, quarterly and yearly close', 'Year-end close').replace(/FOMC minutes/, 'Fed minutes').replace(/FOMC decision/, 'Fed decision');
  // p is the chance of a green close. Under 3 points either side of even it's a coin flip and stays gray.
  const lean = (d) => (!d ? 0 : d.p >= 53 ? 1 : d.p <= 47 ? -1 : 0), CL = {1: 'g1', 0: '', '-1': 'r1'}, LAB = (d) => (!d ? 'No data' : lean(d) > 0 ? '▲ Leans green' : lean(d) < 0 ? '▼ Leans red' : 'Coin flip'), ODDS = (d) => (d.p >= 50 ? Math.round(d.p) + '% green' : Math.round(100 - d.p) + '% red');
  const DAYS = (s) => dd(s, {weekday: 'long', month: undefined, day: undefined});
  // where the day's range is measured from: the last close once the day is under way or next up, otherwise today's price
  function anchor(s, first) {
    const m = get('market'), k = CAL === 'BTC' ? 'BTC' : 'XYZ100', P = Live.px[k] || (m && m[0][k].px); if (!P) return null; if (s !== first) return {px: P, live: true};
    if (CAL === 'BTC') { const c = m && m[0].BTC.d1.find((x) => iso(x.t) === s); return c ? {px: c.o, hi: Math.max(c.h, P), lo: Math.min(c.l, P)} : {px: P, live: true}; }
    let q = add(s, -1); while (!NasEngine.isSession(q)) q = add(q, -1); const t = NasEngine.hours(q).close, c = m && m[0].XYZ100.h1.find((x) => x.t + H === t); return c ? {px: c.c} : {px: P, live: true};
  }
  function detail(s, d, e, a) {
    if (!d) return el('div', 'det', el('p', 'mut', (e ? e + '. ' : '') + 'US markets are closed.')); const f = (g) => (a ? num(a.px * (1 + g / 100)) + ' (' : '') + pc(g) + (a ? ')' : '');
    return el('div', 'det', e ? el('p', 'k', e + '.') : null, kv([['Probable close', LAB(d).replace(/[▲▼] /, '') + ', ' + ODDS(d), 's'], ['Usual top', f(d.up[0])], ['Usual bottom', f(-d.dn[0])], ['Big-day top', f(d.up[1])], ['Big-day bottom', f(-d.dn[1])], a && a.hi ? ['So far today', num(a.lo) + ' to ' + num(a.hi)] : null, ['All ' + DAYS(s) + 's', 'Green ' + Math.round(d.wd[0]) + '% of ' + n0(d.wd[1])], d.md ? ['Around ' + dd(s), 'Green ' + Math.round(d.md[0]) + '% of ' + d.md[1]] : null, ['Any day', 'Green ' + Math.round(cal().score.base) + '%']]),
      el('p', 'k gap', 'About half of days go past the usual lines, and 1 in 10 past the big-day lines.' + (a ? ' Measured from ' + (a.live ? 'the price now, ' : 'the last close, ') + num(a.px) + '.' : '')));
  }
  dash.draw('d-cal', (box) => {
    const c = cal(); if (!c) { wait(box, 'the calendar', 'cal'); return; } let t = today(); if (CAL === 'NAS' && !shut(t) && Date.now() > NasEngine.hours(t).close) t = add(t, 1); const real = today(), ev = events(), out = [], wk = d3.range(7).map((i) => add(t, i)).filter((s) => !shut(s)), first = wk[0];
    const names = (f) => wk.filter((s) => lean(c.days[s]) === f).map(DAYS), G = names(1), R = names(-1), and = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
    out.push(el('p', null, G.length + R.length ? [G.length ? and(G) + (G.length > 1 ? ' lean' : ' leans') + ' green' : '', R.length ? and(R) + (R.length > 1 ? ' lean' : ' leans') + ' red' : ''].filter(Boolean).join('. ') + (G.length + R.length < wk.length ? '. The rest are coin flips.' : '.') : 'Every day here is a coin flip.'));
    const days = el('div', 'days'); wk.forEach((s) => { const d = c.days[s], a = anchor(s, first), L = (g, x) => el('span', 'rg', el('i', null, x), a ? num(a.px * (1 + g / 100)) : '', el('small', null, pc(g))), b = el('button', 'day ' + CL[lean(d)] + (s === real ? ' today' : ''), el('span', null, el('b', null, dd(s, {weekday: 'short', month: undefined, day: undefined})), el('small', null, dd(s))), el('span', null, el('b', 't', lean(d) ? (lean(d) > 0 ? '▲ Green ' : '▼ Red ') + ODDS(d).split(' ')[0] : LAB(d)), el('small', null, !d ? '' : lean(d) ? 'Probable close' : ODDS(d))), d ? el('span', null, L(d.up[0], 'Top'), L(-d.dn[0], 'Bottom')) : el('span'), ev[s] ? el('small', 'ev', '• ' + short(ev[s])) : null); b.type = 'button'; b.setAttribute('aria-expanded', String(openDay === 'w' + s)); b.onclick = () => { openDay = openDay === 'w' + s ? null : 'w' + s; dash.draw('d-cal'); }; days.append(b); if (openDay === 'w' + s) days.append(detail(s, d, ev[s], a)); });
    const S = c.score, foot = el('p', 'k', 'Top and bottom are the usual range: about half of days go further. ' + DAYS(first) + ' is measured from the last close, later days from the price now. ' + (CAL === 'BTC' ? 'BTC days start at 6 PM CT the evening before.' : 'Nasdaq days run 3 PM close to 3 PM close, in XYZ100 prices.') + ' Tap a day for more.'); foot.style.marginTop = '10px';
    out.push(days, foot, el('p', 'note', el('strong', null, 'Use the range, not the color. '), 'Since ' + S.from + ' the range has held up, but the green or red call was right only ' + S.right + '% of the time. Always guessing green was right ' + S.green + '%.'));
    // five weeks at a time, with the swing windows as bars
    const mon = add(t, -((new Date(Date.parse(t)).getUTCDay() + 6) % 7) + page * 35), end = add(mon, 34), W = c.windows.filter((w) => w.to >= mon && w.from <= end), hd = el('div', 'hd'), g = el('div', 'mon'), nav = (x, l, off) => { const b = el('button', 'pg', x); b.type = 'button'; b.setAttribute('aria-label', l); b.disabled = off; b.onclick = () => { page += l === 'Later weeks' ? 1 : -1; openDay = null; dash.draw('d-cal'); }; return b; };
    hd.append(el('h3', null, dd(mon) + ' to ' + dd(end)), el('span', null, nav('‹', 'Earlier weeks', page === 0), ' ', nav('›', 'Later weeks', page >= 2))); hd.style.marginTop = '20px'; hd.querySelector('h3').style.margin = 0; ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((x) => g.append(el('div', 'k', x))); g.style.marginTop = '10px';
    for (let i = 0; i < 35; i++) { const s = add(mon, i), z = shut(s), d = z ? null : c.days[s], G2 = lean(d), w = W.find((x) => s >= x.from && s <= x.to), cell = el('button', 'cell' + (z ? ' shut' : '') + (s < real ? ' past' : ''), el('span', 'c ' + CL[G2] + (s === real ? ' today' : ''), +s.slice(8) === 1 ? dd(s, {day: undefined}) + ' 1' : String(+s.slice(8)), el('small', null, (G2 > 0 ? '▲' : G2 < 0 ? '▼' : '') + (ev[s] ? '•' : ''))), el('i', w ? (w.dir > 0 ? 'bg' : 'br') : '')); cell.type = 'button'; cell.setAttribute('aria-label', dd(s) + ', ' + (z ? 'closed' : d ? LAB(d).replace(/[▲▼] /, '') + ', ' + ODDS(d) : 'no data') + (ev[s] ? ', ' + ev[s] : '')); cell.setAttribute('aria-expanded', String(openDay === 'm' + s)); cell.onclick = () => { openDay = openDay === 'm' + s ? null : 'm' + s; dash.draw('d-cal'); }; g.append(cell); }
    out.push(hd, g); if (openDay && openDay[0] === 'm') { const s = openDay.slice(1), d = shut(s) ? null : c.days[s]; const q = detail(s, d, ev[s], anchor(s, first)); q.prepend(el('div', 'row', el('b', null, dd(s, {weekday: 'short'})), d ? el('span', null, LAB(d)) : null)); q.classList.add('note'); out.push(q); }
    out.push(el('p', 'k key', el('span', null, '▲ green'), el('span', null, '▼ red'), el('span', null, '• event'), el('span', null, 'gray: coin flip'), el('span', null, 'bars: swing windows')));
    W.forEach((w) => out.push(el('div', 'win', el('i', w.dir > 0 ? 'bg' : 'br'), el('span', 'cap', dd(w.from) + ' to ' + dd(w.to), el('small', null, w.grade === 2 ? 'Beat the luck test' : 'Weak evidence')), el('span', 'cap', 'Average ' + pc(w.avg), el('small', null, 'Up ' + w.up + ' of ' + w.n + ', normal ' + pc(w.normal))))));
    if (!W.length) out.push(el('p', 'mut', 'No swing window in these weeks.'));
    box.replaceChildren(...out);
  });

  // ---------- 6 and 7. chart and levels ----------
  let MK = 'XYZ100';
  function marks() {   // the lines that matter for this market: your position first, then the next trade
    const p = plan(), o = {}; if (!p) return o; const q = held().find((x) => coin(x.coin) === MK), t = stopped().length ? null : queue()[0];
    if (q) { o.entry = q.entry; o.stop = q.stop_px; } else if (t && t.mk === MK) { o.stop = t.stop; if (t.watch) o.trigger = t.watch.below; else if (t.setup && t.setup.trigger) o.trigger = t.setup.trigger; }
    const n = p.trades.find((x) => x.market === MK && !x.paper && x.state !== 'done'); if (n) o.kill = n.kill_below; return o;
  }
  dash.draw('d-chart', (box) => {
    const m = get('market'), p = plan(); if (!m || !p) { wait(box, 'the chart', 'market', 'plan_now'); return; }
    const W = Math.max(300, box.clientWidth || 358), Ht = W > 500 ? 300 : 236, R = 74, k = m[0][MK].h4.slice(W > 500 ? -110 : -72), s = p.market[MK], P = Live.px[MK] || s.px, X = marks();
    const L = [['Price ' + num(P), P, '#e8ebf0', null], ['Wk VWAP', s.vwapW, '#8ab4ff', '4 4'], ['Mo VWAP', s.vwapM, '#8a97a8', '2 4'], X.entry ? ['Entry', X.entry, '#e8ebf0', '6 3'] : null, X.stop ? ['Stop', X.stop, '#f58a84', ''] : null, !X.entry && X.trigger ? ['Trigger', X.trigger, '#e8ebf0', '6 3'] : null].filter((l) => l && l[1] != null);
    const lo = Math.min(d3.min(k, (d) => d.l), ...L.map((l) => l[1])), hi = Math.max(d3.max(k, (d) => d.h), ...L.map((l) => l[1])), y = d3.scaleLinear().domain([lo, hi]).range([Ht - 26, 12]), x = d3.scaleBand().domain(d3.range(k.length)).range([0, W - R]).padding(0.3), mid = (i) => x(i) + x.bandwidth() / 2;
    box.replaceChildren(); const v = d3.select(box).append('svg').attr('viewBox', '0 0 ' + W + ' ' + Ht).attr('role', 'img').attr('aria-label', NAME[MK] + ' 4-hour candles. ' + L.map((l) => l[0] + (/\d/.test(l[0]) ? '' : ' ' + num(l[1]))).join(', '));
    const col = (d) => (d.c >= d.o ? '#4fc08d' : '#f0716b'); v.append('g').selectAll('line').data(k).join('line').attr('x1', (d, i) => mid(i)).attr('x2', (d, i) => mid(i)).attr('y1', (d) => y(d.h)).attr('y2', (d) => y(d.l)).attr('stroke', col); v.append('g').selectAll('rect').data(k).join('rect').attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('y', (d) => y(Math.max(d.o, d.c))).attr('height', (d) => Math.max(1, Math.abs(y(d.o) - y(d.c)))).attr('fill', col);
    // labels keep 15 px between them
    const T = L.map((l) => ({l: l, y: y(l[1])})).sort((a, b) => a.y - b.y); for (let r = 0; r < 40; r++) T.forEach((a, i) => { const b = T[i + 1]; if (b && b.ly == null) b.ly = b.y; if (a.ly == null) a.ly = a.y; if (b && b.ly - a.ly < 15) { const f = (15 - (b.ly - a.ly)) / 2; a.ly -= f; b.ly += f; } }); const up = Math.min(0, ...T.map((t) => t.ly - 12)); T.forEach((t) => { t.ly -= up; });
    T.forEach((t) => { if (t.l[3] != null) v.append('line').attr('x1', 0).attr('x2', W - R).attr('y1', t.y).attr('y2', t.y).attr('stroke', t.l[2]).attr('stroke-dasharray', t.l[3] || null); v.append('text').attr('x', W - R + 5).attr('y', t.ly + 4).attr('fill', t.l[2]).text(t.l[0].replace('Price ', '')); });
    [0, k.length >> 1, k.length - 1].forEach((i, j) => v.append('text').attr('x', [0, mid(i), W - R][j]).attr('y', Ht - 6).attr('text-anchor', ['start', 'middle', 'end'][j]).attr('fill', '#a3adba').text(CT(k[i].t, {month: 'short', day: 'numeric'})));
  });
  dash.draw('d-levels', (box) => {
    const p = plan(); $('lv-h').textContent = NAME[MK] + ' levels'; if (!p) { wait(box, 'levels', 'plan_now'); return; } const s = p.market[MK], P = Live.px[MK] || s.px, X = marks(), o = s.levels.map((l) => [l.px, l.name.charAt(0).toUpperCase() + l.name.slice(1).replace(/ \+ 0\./, ' and 0.').replace('fib', 'fib')]);
    if (X.trigger) o.push([X.trigger, 'Trigger for the next trade']); if (X.entry) o.push([X.entry, 'Your entry']); if (X.stop) o.push([X.stop, X.entry ? 'Your stop' : 'Stop for the next trade', 'dn']); if (X.kill) o.push([X.kill, 'Cancel or exit on a daily close under']);
    const K = MK === 'BTC' && get('daily3'), b = K && SignalEngine.breakout(K.find((r) => r.coin === 'BTC').k, Date.now(), P); if (b && b.state === 'wait') o.push([b.trigger, 'Paper breakout trigger']);
    const m = {}; o.forEach((l) => { const k = Math.round(l[0]); if (m[k]) m[k][1] += ' and ' + l[1].charAt(0).toLowerCase() + l[1].slice(1); else m[k] = l; });
    box.replaceChildren(...Object.values(m).concat([[P, 'Price now', 'now']]).sort((a, z) => z[0] - a[0]).map((l) => el('div', 'lv' + (l[2] === 'now' ? ' on' : ''), el('b', null, num(l[0])), el('span', l[2] === 'dn' ? 'dn' : '', l[1]), el('span', null, l[2] === 'now' ? 'Live' : pc((l[0] / P - 1) * 100)))));
  });

  // ---------- 8. folded ----------
  dash.draw('d-tests', (box) => {
    const T = get('setup_tests'); if (!T) { wait(box, 'the tests', 'setup_tests'); return; }
    box.replaceChildren(el('p', 'mut', 'Historical. Nasdaq-100 since 1986, after fees, slippage and funding. Together, the three that passed would have made about 0.6% of the account a year since 2010. 725 other entries, stops, exits and filters were tried and none did reliably better.'), ...T.map((t) => { const d = el('details', null, el('summary', null, 'Result by year since 2010, in R'), el('div', 'yrs', ...t.years.map(([y, v]) => el('div', null, el('span', null, String(y)), el('span', v > 0 ? 'up' : v < 0 ? 'dn' : '', (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1)))))); return el('div', 'tst', el('div', 'row', el('b', null, t.name), el('span', t.keep ? '' : 'mut', t.keep ? 'Kept' : 'Removed')), el('p', 'mut', (t.r < 0 ? '−' : '+') + Math.abs(t.r).toFixed(2) + 'R average over ' + n0(t.n) + ' trades, ' + t.win + '% won. Worst losing streak ' + t.streak + ', max drawdown ' + t.dd + 'R, ' + t.lose + ' of 17 years lost.'), d); }));
  });
  dash.draw('d-score', (box) => { const C = get('cal'); if (!C) { wait(box, 'the calendar tests', 'cal'); return; } box.replaceChildren(...C.map((c) => { const t = c.test; return el('div', 'tst', el('b', null, c.market === 'BTC' ? 'BTC' : 'Nasdaq'), el('p', 'mut', 'Since ' + c.score.from + ', over ' + n0(c.score.n) + ' days, the green or red call was right ' + c.score.right + '%. Always guessing green was right ' + c.score.green + '%.'), el('p', 'mut', 'Range: ' + c.score.past[0] + '% of days passed the usual top and ' + c.score.past[2] + '% the usual bottom (50% expected). ' + c.score.past[1] + '% passed the big-day top and ' + c.score.past[3] + '% the big-day bottom (10% expected).'), el('p', 'mut', t.win_real ? t.win_real + ' swing windows beat luck.' : 'No swing window beat luck.')); })); });
  dash.draw('d-events', (box) => { const E = get('events'); if (!E) { wait(box, 'events', 'events'); return; } const t = ctDay(Date.now()); box.replaceChildren(...E.filter((e) => e.date >= t).map((e) => el('div', 'li', el('div', null, dd(e.date, {weekday: 'short'})), el('div', null, short(e.event))))); });
  dash.draw('d-acct', (box) => {
    const p = plan(), A = get('hl_account'); if (!p || !A) { wait(box, 'your account', 'hl_account', 'plan_now'); return; } const r = A.find((x) => x.kind === 'pnl') || {}, s = (v) => (v == null ? '—' : (v < 0 ? '−' : '+') + usd(Math.abs(v))), o = A.filter((x) => x.kind === 'order');
    box.replaceChildren(kv([['Equity', usd(equity())], ['Today, after fees and funding', s(r.day)], ['This week', s(r.week)]].concat(p.guard.filter((g) => ['Today', 'This week'].indexOf(g.label) < 0).map((g) => [g.label, (g.ok ? '✓ ' : '✗ ') + g.value, g.ok ? '' : 'dn']))), ...(o.length ? [el('h3', null, 'Open orders')].concat(o.map((x) => el('p', 'mut', x.side + ' ' + x.size + ' ' + coin(x.coin) + ', ' + x.type + ' at ' + num(x.trigger || x.price)))) : []));
  });
  dash.draw('d-review', (box) => { const R = get('plan_review'); if (!R) { wait(box, 'the changes', 'plan_review'); return; } box.replaceChildren(...R.map((r) => el('div', 'tst', el('div', 'row', el('b', null, r.item), el('span', 'mut', r.verdict)), el('p', 'mut', r.now)))); });
  dash.draw('d-limits', (box) => { const R = get('plan_rules'); if (!R) return; const l = R[0].limits; box.textContent = l.max_risk_pct + '% risk per trade at most. ' + l.max_leverage + 'x leverage. Stop for the day at ' + l.day_loss_pct + '% lost, for the week at ' + l.week_loss_pct + '%. A stop on every position. One Nasdaq position at a time.'; });

  const LIVE = ['d-stand', 'd-now', 'd-pos', 'd-next', 'd-setups', 'd-chart', 'd-levels']; function all() { LIVE.forEach((n) => dash.draw(n)); }
  const seg = (a, f) => document.querySelectorAll('[data-' + a + ']').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('[data-' + a + ']').forEach((z) => z.setAttribute('aria-pressed', String(z === b))); f(b.dataset[a]); }));
  seg('cal', (v) => { CAL = v; openDay = null; dash.draw('d-cal'); }); seg('ch', (v) => { MK = v; dash.draw('d-chart'); dash.draw('d-levels'); });
  // bookmarks from the old page
  const OLD = {trades: 'next', account: 'position', signals: 'setups', week: 'calendar', ucal: 'calendar', events: 'more', review: 'more', phases: 'more', track: 'calendar'}, k = location.hash.slice(1); if (OLD[k]) location.replace('#' + OLD[k]); else if (k && !$(k)) location.replace('research.html#' + k);
})();
