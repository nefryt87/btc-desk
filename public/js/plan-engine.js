// plan-engine.js: the one trade plan, checked against live prices.
// Pure functions, no page or network access, so the website, the tests and the morning report all get the same answer.
//   PlanEngine.evaluate({rules, market: {BTC: {px, chg24, h1, h4, d1}, XYZ100: {...}}, account, realized, now})
// Candles are oldest first: {t, o, h, l, c, v} with t = open time in ms. The last one may still be open.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PlanEngine = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const H = 3600e3, D = 24 * H, CT = 6 * H;                       // CT = UTC-6 for the whole plan window (Nov-Mar)
  const ms = (s) => Date.parse(s);
  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const ctDate = (t) => new Date(t - CT).toISOString().slice(0, 10);
  const ctTime = (t) => new Date(t).toLocaleString('en-US', {timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' CT';
  const closed = (k, len, now) => k.filter((x) => x.t + len <= now);
  const max = (a) => Math.max.apply(null, a), min = (a) => Math.min.apply(null, a);
  const weekStart = (t) => { const d = Math.floor(t / D) * D; return d - ((new Date(d).getUTCDay() + 6) % 7) * D; };   // Monday 00:00 UTC
  function atr(k, n) {
    const tr = []; for (let i = 1; i < k.length; i++) tr.push(Math.max(k[i].h - k[i].l, Math.abs(k[i].h - k[i - 1].c), Math.abs(k[i].l - k[i - 1].c)));
    const s = tr.slice(-(n || 14)); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null;
  }
  function vwap(k, from, to) {
    let pv = 0, v = 0; k.forEach((x) => { if (x.t >= from && (to == null || x.t < to)) { pv += (x.h + x.l + x.c) / 3 * x.v; v += x.v; } });
    return v ? pv / v : null;
  }

  function snapshot(m, now, realized) {
    const h4 = closed(m.h4, 4 * H, now), d1 = closed(m.d1, D, now), day = Math.floor(now / D) * D, wk = weekStart(now), mo = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1);
    const w7 = m.h4.filter((x) => x.t >= now - 7 * D), a4 = atr(h4), aD = atr(d1);
    const s = {px: m.px, chg24: m.chg24, atr4h: a4, atrD: aD, lo7: min(w7.map((x) => x.l)), hi7: max(w7.map((x) => x.h)),
      vwapD: vwap(m.h1, day), vwapW: vwap(m.h1, wk), vwapM: m.h4[0] && m.h4[0].t <= mo ? vwap(m.h4, mo) : null,
      sma20: d1.length >= 19 ? (d1.slice(-19).reduce((a, x) => a + x.c, 0) + m.px) / 20 : null};
    s.rangePct = Math.round((s.px - s.lo7) / (s.hi7 - s.lo7) * 100);
    // levels: fibs of the 14-day swing are only shown where they land on another level (within a quarter of a 4h ATR)
    const w14 = m.h4.filter((x) => x.t >= now - 14 * D), lo = w14.reduce((a, b) => (b.l < a.l ? b : a)), hi = w14.reduce((a, b) => (b.h > a.h ? b : a));
    const base = [['7-day high', s.hi7], ['7-day low', s.lo7], ['daily VWAP', s.vwapD], ['weekly VWAP', s.vwapW], ['monthly VWAP', s.vwapM], ['20-day average', s.sma20], ['realized price', realized],
      ['14-day high', hi.h], ['14-day low', lo.l]].filter((x) => x[1] != null && !(x[0] === '14-day high' && hi.h === s.hi7) && !(x[0] === '14-day low' && lo.l === s.lo7));
    const up = lo.t < hi.t, R = hi.h - lo.l;
    const lv = base.map((x) => ({name: x[0], px: x[1]}));
    [0.382, 0.5, 0.618, 0.786].forEach((f) => { const p = up ? hi.h - f * R : lo.l + f * R; const near = lv.filter((x) => Math.abs(x.px - p) <= 0.25 * a4).sort((a, b) => Math.abs(a.px - p) - Math.abs(b.px - p))[0]; if (near) near.fib = f; });
    s.levels = lv.sort((a, b) => b.px - a.px).map((x) => ({name: x.name + (x.fib ? ' + ' + x.fib + ' fib' : ''), px: Math.round(x.px), side: x.px > s.px ? 'above' : 'below'}));
    s.swing = {lo: lo.l, hi: hi.h, up: up};
    return s;
  }

  // The stop that protects a position: reduce-only stop orders on the closing side, triggered on the losing side of the price.
  // A take-profit doesn't count, and neither does a stop that covers only part of the size.
  function stopInfo(p, orders) {
    const long = p.size > 0, mark = Math.abs(p.value / p.size), n = Math.abs(p.size);
    const s = (orders || []).filter((o) => o.coin === p.coin && /^stop/i.test(o.type || '') && o.reduce !== false && (o.side === 'Buy') === !long && o.trigger && (long ? o.trigger < mark : o.trigger > mark));
    const whole = s.filter((o) => o.tpsl || !o.size), part = s.filter((o) => !(o.tpsl || !o.size)), cover = whole.length ? n : Math.min(n, part.reduce((a, o) => a + o.size, 0));
    const px = whole.length ? (long ? max(whole.map((o) => o.trigger)) : min(whole.map((o) => o.trigger))) : part.length ? part.reduce((a, o) => a + o.trigger * o.size, 0) / part.reduce((a, o) => a + o.size, 0) : null;
    return {has_stop: cover >= n * 0.98, stop_cover: n ? cover / n : 0, stop_px: px, stop_loss: px == null ? null : Math.max(0, (long ? p.entry - px : px - p.entry) * cover)};
  }

  function build(tr, entry, stop, eq, extra) {
    const risk = eq * tr.risk_pct / 100, d = Math.abs(entry - stop), size = d ? risk / d : 0, sg = tr.side === 'Long' ? 1 : -1;
    return Object.assign({entry: entry, stop: stop, stopPct: d / entry * 100, risk: risk, size: size, notional: size * entry, lev: eq ? size * entry / eq : 0,
      t1: tr.tp_r ? entry + sg * d * tr.tp_r[0] : null, t2: tr.tp_r ? entry + sg * d * tr.tp_r[1] : null}, extra || {});
  }

  // what has to happen next for the dip rule: which daily close decides, and whether the VWAP pullback can fire yet
  function nextDaily(now, start, close, s, hrs) {
    let t = Math.floor(Math.max(now, start) / D) * D; while ([0, 6].indexOf(new Date(t).getUTCDay()) >= 0) t += D;
    return {at: t + D, below: t === Math.floor(now / D) * D ? close : null, vwap: s.vwapW, armed: hrs.length >= 12 && hrs.slice(6).some((x) => x.c > s.vwapW * 1.002), arm: s.vwapW * 1.002, pull: s.vwapW * 1.001};
  }
  // a paper trade is followed from its entry time but never becomes an order
  function paper(tr, m, s, ctx, o) {
    const e0 = ms(tr.entry_at); if (ctx.now < e0) return {state: 'wait', need: 'On paper only. ' + o.need};
    const at = m.h1.filter((x) => x.t >= e0), c = at[0], vw = vwap(m.h1, weekStart(e0), e0), a = atr(m.d1.filter((x) => x.t + D <= e0)); if (!c || !vw || !a) return {state: 'paper', need: 'On paper only. Waiting for the entry candle'};
    if (c.o <= vw) return {state: 'off', need: 'Skipped on paper: price was under the weekly VWAP at the entry time'};
    const stop = c.o - a; let out = null, why = null;
    for (const x of at) { if (x.t >= ms(tr.end)) { out = x.o; why = 'time'; break; } if (x.l <= stop) { out = Math.min(x.o, stop); why = 'stop'; break; } if ((x.t + H) % D === 0 && x.t + H <= ctx.now) { const w = vwap(m.h1, weekStart(x.t), x.t + H); if (w && x.c < w) { out = x.c; why = 'daily close under the weekly VWAP'; break; } } }
    const r = ((out == null ? s.px : out) - c.o) / a;
    return {state: 'paper', paper_trade: {entry: c.o, stop: stop, out: out, why: why, r: r}, need: (out == null ? 'Running on paper from ' + usd(c.o) + ', now ' : 'Finished on paper (' + why + '): ') + (r >= 0 ? '+' : '\u2212') + Math.abs(r).toFixed(1) + 'R'};
  }

  const rulesFor = {
    // buy a down day or a pullback to the weekly VWAP
    dip(tr, m, s, ctx) {
      const d = closed(m.d1, D, ctx.now), last = d[d.length - 1], prev = d[d.length - 2], open = ctx.now >= ms(tr.start);
      const isWk = (x) => { const w = new Date(x.t).getUTCDay(); return w > 0 && w < 6; };
      const low10 = min(d.filter(isWk).slice(-10).map((x) => x.l).concat(m.d1.slice(-1).map((x) => x.l)));
      const down = open && last.t + D > ms(tr.start) && isWk(last) && last.c < prev.c;
      const wk = weekStart(ctx.now), hrs = closed(m.h1, H, ctx.now).filter((x) => x.t >= wk);
      const pull = hrs.length >= 12 && hrs.slice(6).some((x) => x.c > s.vwapW * 1.002) && s.px <= s.vwapW * 1.001;
      const st = Math.min(low10 * 0.999, s.px - s.atrD), b = build(tr, s.px, st, ctx.eq, {low10: low10});
      const checks = [[down, 'Last daily candle closed down' + (open ? '' : ' (counts from ' + tr.start_label + ')')], [pull, 'Or: pullback to the weekly VWAP (' + usd(s.vwapW) + ')'], [last.c >= tr.kill_below, 'Daily close above the ' + usd(tr.kill_below) + ' kill level']];
      if (last.c < tr.kill_below) return {state: 'off', checks: checks, setup: b, projected: true, need: 'Cancelled: a daily candle closed under ' + usd(tr.kill_below)};
      return {state: open && (down || pull) ? 'go' : 'wait', checks: checks, setup: b, projected: !(open && (down || pull)), watch: nextDaily(ctx.now, ms(tr.start), last.c, s, hrs), need: 'A daily close (6 pm CT) lower than the day before, or a pullback to the weekly VWAP'};
    },
    // enter at one fixed time if price is above the weekly VWAP
    timed(tr, m, s, ctx) {
      const e0 = ms(tr.entry_at), above = s.px > s.vwapW, b = build(tr, s.px, s.px - s.atrD, ctx.eq);
      const d = closed(m.d1, D, ctx.now), last = d[d.length - 1], lv = vwap(m.h1, weekStart(last.t), last.t + D);
      if (last.t >= e0 && lv != null && last.c < lv) ctx.exit = 'the last daily candle closed under the weekly VWAP';
      const checks = [[ctx.now >= e0, 'Entry time: ' + tr.entry_label], [above, 'Price above the weekly VWAP (' + usd(s.vwapW) + ')']];
      if (ctx.now < e0) return {state: 'wait', checks: checks, setup: b, projected: true, need: 'Buy on ' + tr.entry_label + ', only if price is above the weekly VWAP then'};
      if (ctx.now > e0 + 2 * H) return {state: 'missed', checks: checks, setup: b, need: 'The entry time has passed. Skip it rather than chase'};
      return above ? {state: 'go', checks: checks, setup: b} : {state: 'off', checks: checks, setup: b, projected: true, need: 'Price is under the weekly VWAP, so the rule says skip'};
    }
  };

  function evaluate(inp) {
    if (inp.account && inp.account.orders) inp.account.positions.forEach((p) => Object.assign(p, stopInfo(p, inp.account.orders)));
    const R = inp.rules, now = inp.now, A = inp.account || {equity: 0, positions: []}, eq = A.equity || 0, L = R.limits, M = {};
    Object.keys(inp.market).forEach((k) => { M[k] = snapshot(inp.market[k], now, k === 'BTC' ? inp.realized : null); });
    if (M.BTC && inp.realized) M.BTC.realized = Math.round(inp.realized);
    const coinOf = (c) => String(c).replace('xyz:', ''), ctx = {now: now, eq: eq, realized: inp.realized, fired: {}};
    const ev = R.events.map((e) => ({label: e.label, t: ms(e.at)})), near = ev.find((e) => Math.abs(e.t - now) <= L.event_minutes * 60e3);
    const nasShut = R.nasdaq_closed.find((c) => now >= ms(c.from) && now < ms(c.to)), wkd = (() => { const w = new Date(now - CT).getUTCDay(); return w === 0 || w === 6; })();
    const pnl = A.pnl || null, dayLim = -eq * L.day_loss_pct / 100, wkLim = -eq * L.week_loss_pct / 100;

    const trades = R.trades.map((tr) => {
      const st = ms(tr.start), en = ms(tr.end), pos = A.positions.find((p) => coinOf(p.coin) === tr.market && (p.size > 0) === (tr.side === 'Long'));
      const o = {id: tr.id, name: tr.name, market: tr.market, side: tr.side, core: tr.core, window: tr.window, exit: tr.exit, kill: tr.kill, why: tr.why, evidence: tr.evidence || null, risk_pct: tr.risk_pct, unit: tr.unit, starts: st, ends: en, kill_below: tr.kill_below || null, entry_label: tr.entry_label || null};
      const x = rulesFor[tr.rule](tr, inp.market[tr.market], M[tr.market], ctx); Object.assign(o, x);
      o.paper = !!tr.paper;
      if (tr.paper) { Object.assign(o, paper(tr, inp.market[tr.market], M[tr.market], ctx, o)); if (now >= en) o.state = 'done'; return o; }
      if (now >= en) { o.state = 'done'; o.need = 'Window ended'; return o; }
      const exit = tr.rule === 'timed' ? ctx.exit : tr.rule === 'dip' && x.state === 'off' ? 'a daily candle closed under ' + usd(tr.kill_below) : null;
      if (pos && now >= st && ctx.fired[tr.id] !== false) { o.state = 'open'; o.position = pos; o.exit_now = exit || null; o.need = exit ? 'Exit now: ' + exit : 'Position is open. ' + tr.exit; return o; }
      if (now < st && tr.rule !== 'timed') { o.state = 'later'; o.need = 'Opens ' + tr.start_label + '. Trigger: ' + x.need.charAt(0).toLowerCase() + x.need.slice(1); return o; }
      if (o.state === 'go') {
        const why = near ? 'within ' + L.event_minutes + ' minutes of ' + near.label : tr.market === 'XYZ100' && nasShut ? nasShut.label : tr.market === 'XYZ100' && wkd ? 'the weekend' : null;
        if (why) { o.state = 'blocked'; o.need = 'Trigger is met, but no new entries during ' + why; }
        else if (A.positions.length >= L.max_open) { o.state = 'blocked'; o.need = 'Trigger is met, but you already have ' + A.positions.length + ' positions open (limit ' + L.max_open + ')'; }
        else if (pnl && (pnl.day <= dayLim || pnl.week <= wkLim)) { o.state = 'blocked'; o.need = 'Trigger is met, but you\'re past a loss limit'; }
        else o.need = tr.side + ' ' + tr.market + ' now, with the stop in the same ticket';
      }
      return o;
    });

    const lev = eq ? A.positions.reduce((a, p) => a + Math.abs(p.value), 0) / eq : 0, live = trades.filter((t) => ['open', 'go'].indexOf(t.state) >= 0);
    const guard = [];
    const add = (ok, label, value, note) => guard.push({ok: ok, label: label, value: value, note: note || ''});
    add(lev <= L.max_leverage, 'Leverage', lev.toFixed(1) + 'x of ' + L.max_leverage + 'x', lev > L.max_leverage ? 'Over the limit. Cut size to ' + usd(eq * L.max_leverage) + ' total or less' : '');
    const nostop = A.positions.filter((p) => !p.has_stop);
    add(!nostop.length, 'Stops', A.positions.length ? (nostop.length ? 'missing on ' + nostop.map((p) => coinOf(p.coin) + (p.stop_cover ? ' (only ' + Math.round(p.stop_cover * 100) + '% covered)' : '')).join(', ') : 'all set') : 'no positions', nostop.length ? 'Place the stop now' : '');
    const lossAt = A.positions.reduce((a, p) => Math.max(a, p.stop_loss || 0), 0), lossLim = eq * L.max_risk_pct / 100;
    if (A.positions.length && !nostop.length && L.max_risk_pct) add(lossAt <= lossLim * 1.05, 'Risk per trade', usd(lossAt) + ' (limit ' + usd(lossLim) + ')', lossAt > lossLim * 1.05 ? 'Cut size or move the stop closer' : '');
    add(A.positions.length <= L.max_open, 'Open trades', A.positions.length + ' of ' + L.max_open);
    if (pnl) {
      add(pnl.day > dayLim, 'Today', (pnl.day < 0 ? '−' : '+') + usd(Math.abs(pnl.day)) + ' (limit −' + usd(-dayLim) + ')', pnl.day <= dayLim ? 'Stop trading until tomorrow' : '');
      add(pnl.week > wkLim, 'This week', (pnl.week < 0 ? '−' : '+') + usd(Math.abs(pnl.week)) + ' (limit −' + usd(-wkLim) + ')', pnl.week <= wkLim ? 'Stay flat until Monday' : '');
    }
    add(eq > L.plan_floor, 'Account floor', usd(eq) + ' (floor ' + usd(L.plan_floor) + ')', eq <= L.plan_floor ? 'Plan stopped: no new trades through Jan 31' : '');
    trades.forEach((t) => {
      if (t.state !== 'open') return;
      if (t.exit_now) add(false, t.id, 'exit rule hit', 'Close it: ' + t.exit_now);
      const x = Math.abs(t.position.value) / t.setup.notional; if (x > 1.5) add(false, t.id + ' size', x.toFixed(1) + ' times the plan size', 'Plan size is about ' + usd(t.setup.notional));
    });
    A.positions.forEach((p) => { if (!trades.some((t) => t.state === 'open' && t.position === p)) add(false, coinOf(p.coin) + ' ' + (p.size > 0 ? 'long' : 'short'), 'not in the plan', 'No plan trade matches this position right now'); });

    const phase = R.phases.find((p) => ctDate(now) >= p.start && ctDate(now) <= p.end) || null, go = trades.filter((t) => t.state === 'go'), next = ev.filter((e) => e.t > now).sort((a, b) => a.t - b.t)[0];
    const bad = guard.filter((g) => !g.ok);
    let call;
    if (bad.length) call = 'Fix first: ' + bad.map((g) => g.label.toLowerCase() + ' ' + g.value).join('; ') + '.';
    else if (go.length) call = go.map((t) => t.need).join('. ') + '.';
    else if (!phase) call = 'The plan window has ended. Time for a new review.';
    else if (trades.some((t) => t.state === 'open')) call = 'Hold the plan position. No new trade right now.';
    else call = 'No plan trade right now. ' + phase.call;
    return {asof: new Date(now).toISOString(), asof_ct: ctTime(now), call: call, tone: bad.length ? 'bad' : go.length ? 'go' : 'wait', phase: phase, equity: eq, market: M, trades: trades, guard: guard, next_event: next ? {label: next.label, at_ct: ctTime(next.t)} : null, live: live.length};
  }
  return {evaluate: evaluate, snapshot: snapshot, stopInfo: stopInfo, atr: atr, vwap: vwap};
});
