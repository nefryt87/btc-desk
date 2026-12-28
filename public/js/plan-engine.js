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

  function build(tr, entry, stop, eq, extra) {
    const risk = eq * tr.risk_pct / 100, d = Math.abs(entry - stop), size = d ? risk / d : 0, sg = tr.side === 'Long' ? 1 : -1;
    return Object.assign({entry: entry, stop: stop, stopPct: d / entry * 100, risk: risk, size: size, notional: size * entry, lev: eq ? size * entry / eq : 0,
      t1: tr.tp_r ? entry + sg * d * tr.tp_r[0] : null, t2: tr.tp_r ? entry + sg * d * tr.tp_r[1] : null}, extra || {});
  }

  const rulesFor = {
    // 4h close back above the 7-day low after price traded below it
    sweep(tr, m, s, ctx) {
      const k = closed(m.h4, 4 * H, ctx.now), n = k.length, gap = (e) => Math.max(e * tr.min_stop_pct / 100, s.atr4h);
      let hit = null;
      for (let j = Math.max(42, n - 12); j < n; j++) {
        const ref = min(k.slice(j - 42, j).map((x) => x.l));
        if (k[j].l >= ref) continue;
        let low = k[j].l;
        for (let i = j; i < n; i++) { low = Math.min(low, k[i].l); if (k[i].c > ref) { hit = {ref: ref, low: low, bar: k[i]}; break; } }
      }
      let ever = false;
      for (let j = 42; j < n && !ever; j++) { const ref = min(k.slice(j - 42, j).map((x) => x.l)); if (k[j].l < ref) for (let i = j; i < Math.min(n, j + 12); i++) if (k[i].c > ref && k[i].t + 4 * H > ms(tr.start)) { ever = true; break; } }
      ctx.fired[tr.id] = ever;
      const checks = [];
      if (!hit) {
        const swept = s.px < s.lo7 * 1.0001 || k.slice(-12).some((x, i) => { const g = n - 12 + i; return g >= 42 && x.l < min(k.slice(g - 42, g).map((y) => y.l)); });
        checks.push([swept, 'Price trades under the 7-day low (' + usd(s.lo7) + ')'], [false, 'A 4h candle then closes back above it']);
        const e = s.lo7 * 1.002; return {state: 'wait', checks: checks, setup: build(tr, e, e - gap(e), ctx.eq), projected: true, need: 'A drop under ' + usd(s.lo7) + ', then a 4h close back above it'};
      }
      checks.push([true, 'Traded under the 7-day low (' + usd(hit.ref) + ')'], [true, '4h closed back above it at ' + usd(hit.bar.c) + ', ' + ctTime(hit.bar.t + 4 * H)]);
      const e = hit.bar.c, st = Math.min(hit.low * 0.999, e - gap(e)), b = build(tr, e, st, ctx.eq);
      if (s.px <= st) return {state: 'missed', checks: checks, setup: b, need: 'That signal already hit its stop. Wait for a new sweep'};
      if ((s.px - e) / (b.t1 - e) > 0.4) return {state: 'missed', checks: checks, setup: b, need: 'Price already moved over 40% of the way to target 1. Don\'t chase'};
      return {state: 'go', checks: checks, setup: b};
    },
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
      return {state: open && (down || pull) ? 'go' : 'wait', checks: checks, setup: b, projected: !(open && (down || pull)), need: 'A daily close lower than the day before, or a pullback to the weekly VWAP'};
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
    },
    // short a daily close back under the weekly VWAP after a bounce above it
    fade(tr, m, s, ctx) {
      const d = closed(m.d1, D, ctx.now), at = (x) => vwap(m.h1, weekStart(x.t), x.t + D), n = d.length, last = d[n - 1];
      const under = at(last) != null && last.c < at(last), bounced = d.slice(n - 6, n - 1).some((x) => { const v = at(x); return v != null && x.c > v; });
      const wks = {}; d.forEach((x) => { if (x.t >= ms(tr.start) - 7 * D) wks[weekStart(x.t)] = x; });
      const over = ctx.realized != null && Object.keys(wks).some((w) => Number(w) + 7 * D <= ctx.now && wks[w].c > ctx.realized);
      const gap = Math.max(s.px * tr.min_stop_pct / 100, s.atr4h), b = build(tr, s.px, s.px + gap, ctx.eq), open = ctx.now >= ms(tr.start), fresh = last.t + D > ms(tr.start);
      const checks = [[bounced, 'A daily close above the weekly VWAP in the last 5 days'], [under, 'Then a daily close back under it'], [!over, 'No weekly close above realized price' + (ctx.realized ? ' (' + usd(ctx.realized) + ')' : '')]];
      if (over) return {state: 'off', checks: checks, setup: b, projected: true, need: 'Cancelled: a week closed above realized price'};
      ctx.fired[tr.id] = d.some((x, i) => i > 5 && x.t + D > ms(tr.start) && at(x) != null && x.c < at(x) && d.slice(i - 5, i).some((y) => { const v = at(y); return v != null && y.c > v; }));
      const go = open && fresh && under && bounced;
      return {state: go ? 'go' : 'wait', checks: checks, setup: b, projected: !go, need: 'A daily close back under the weekly VWAP after a bounce above it'};
    }
  };

  function evaluate(inp) {
    const R = inp.rules, now = inp.now, A = inp.account || {equity: 0, positions: []}, eq = A.equity || 0, L = R.limits, M = {};
    Object.keys(inp.market).forEach((k) => { M[k] = snapshot(inp.market[k], now, k === 'BTC' ? inp.realized : null); });
    if (M.BTC && inp.realized) M.BTC.realized = Math.round(inp.realized);
    const coinOf = (c) => String(c).replace('xyz:', ''), ctx = {now: now, eq: eq, realized: inp.realized, fired: {}};
    const ev = R.events.map((e) => ({label: e.label, t: ms(e.at)})), near = ev.find((e) => Math.abs(e.t - now) <= L.event_minutes * 60e3);
    const nasShut = R.nasdaq_closed.find((c) => now >= ms(c.from) && now < ms(c.to)), wkd = (() => { const w = new Date(now - CT).getUTCDay(); return w === 0 || w === 6; })();
    const pnl = A.pnl || null, dayLim = -eq * L.day_loss_pct / 100, wkLim = -eq * L.week_loss_pct / 100;

    const trades = R.trades.map((tr) => {
      const st = ms(tr.start), en = ms(tr.end), pos = A.positions.find((p) => coinOf(p.coin) === tr.market && (p.size > 0) === (tr.side === 'Long'));
      const o = {id: tr.id, name: tr.name, market: tr.market, side: tr.side, core: tr.core, window: tr.window, exit: tr.exit, kill: tr.kill, why: tr.why, risk_pct: tr.risk_pct, unit: tr.unit, starts: st, ends: en};
      const x = rulesFor[tr.rule](tr, inp.market[tr.market], M[tr.market], ctx); Object.assign(o, x);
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
    add(!nostop.length, 'Stops', A.positions.length ? (nostop.length ? 'missing on ' + nostop.map((p) => coinOf(p.coin)).join(', ') : 'all set') : 'no positions', nostop.length ? 'Place the stop now' : '');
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
  return {evaluate: evaluate, snapshot: snapshot, atr: atr, vwap: vwap};
});
