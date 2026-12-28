// nas-engine.js: the tested Nasdaq-100 setups, evaluated live. Pure functions, shared by the pages, plan_status.py and the tests.
// Daily bars are cash sessions (8:30 am - 3:00 pm CT). Finished sessions missing from the file, and today's session so far, are built from XYZ100 candles.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.NasEngine = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = 864e5, HOL = ['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'], HALF = ['2026-12-24', '2027-11-26'];
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  // New York is UTC-4 from the second Sunday of March to the first Sunday of November
  function nyOff(ds) { const y = +ds.slice(0, 4), m1 = new Date(Date.UTC(y, 2, 1)).getUTCDay(), n1 = new Date(Date.UTC(y, 10, 1)).getUTCDay(); return ds >= day(Date.UTC(y, 2, 1 + (7 - m1) % 7 + 7)) && ds < day(Date.UTC(y, 10, 1 + (7 - n1) % 7)) ? 4 : 5; }
  const isSession = (ds) => { const w = new Date(ds + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6 && HOL.indexOf(ds) < 0; };
  const hours = (ds) => { const b = Date.parse(ds + 'T00:00:00Z') + nyOff(ds) * 3600e3; return {open: b + 9.5 * 3600e3, close: b + (HALF.indexOf(ds) >= 0 ? 13 : 16) * 3600e3}; };
  const next = (ds) => { let t = Date.parse(ds + 'T00:00:00Z'); do t += D; while (!isSession(day(t))); return day(t); };

  // daily: [{d,o,h,l,c}] from the file; m15/h1: XYZ100 candles {t,o,h,l,c}; returns finished bars plus today's open bar if the session is running
  function sessions(daily, m15, h1, now, px) {
    const bars = daily.map((x) => Object.assign({}, x)); let live = null, gap = null, ds = next(bars[bars.length - 1].d);
    for (let g = 0; g < 30; g++, ds = next(ds)) {
      const h = hours(ds); if (h.open > now) break;
      let k = (m15 || []).filter((x) => x.t >= h.open && x.t < h.close); const full = m15 && m15.length && m15[0].t <= h.open;
      if (!full) k = (h1 || []).filter((x) => x.t >= h.open - 1800e3 && x.t < h.close);
      if (!k.length) { if (h.close <= now) gap = ds; continue; }
      const b = {d: ds, o: k[0].o, h: Math.max.apply(null, k.map((x) => x.h)), l: Math.min.apply(null, k.map((x) => x.l)), c: k[k.length - 1].c, perp: true};
      if (h.close <= now) bars.push(b); else { b.c = px; b.h = Math.max(b.h, px); b.l = Math.min(b.l, px); live = b; }
    }
    return {bars: bars, live: live, gap: gap};
  }

  function ind(b) {
    const n = b.length, c = b.map((x) => x.c), S = {}, out = {c: c};
    const sma = (k) => S[k] || (S[k] = c.map((_, i) => { if (i < k - 1) return null; let s = 0; for (let j = i - k + 1; j <= i; j++) s += c[j]; return s / k; }));
    const rsi = (k) => { let u = 0, v = 0; const st = []; const r = c.map((x, i) => { if (!i) return null; const d = x - c[i - 1]; if (i === 1) { u = Math.max(d, 0); v = Math.max(-d, 0); } else { u = (u * (k - 1) + Math.max(d, 0)) / k; v = (v * (k - 1) + Math.max(-d, 0)) / k; } st[i] = [u, v]; return v ? 100 - 100 / (1 + u / v) : 100; }); r.st = st; return r; };
    let a = 0; out.atr = b.map((x, i) => { if (!i) return null; const t = Math.max(x.h - x.l, Math.abs(x.h - c[i - 1]), Math.abs(x.l - c[i - 1])); a = i <= 14 ? a + t / 14 : (a * 13 + t) / 14; return i >= 14 ? a : null; });
    out.atrc = c.map((_, i) => { if (i < 14) return null; let s = 0; for (let j = i - 13; j <= i; j++) s += Math.abs(c[j] - c[j - 1]); return s / 14; });
    out.ibs = b.map((x) => (x.h > x.l ? (x.c - x.l) / (x.h - x.l) : 0.5)); let dn = 0; out.dn = c.map((x, i) => (dn = i && x < c[i - 1] ? dn + 1 : 0));
    out.eom = b.map((x) => next(x.d).slice(0, 7) !== x.d.slice(0, 7)); out.sma = sma; out.rsi2 = rsi(2); out.rsi14 = rsi(14); return out;
  }

  const max = (a) => Math.max.apply(null, a), min = (a) => Math.min.apply(null, a);
  const SYS = [
    {id: 'SNAP', name: 'NQ Snapback', risk: 1, sig: (x, i) => x.rsi2[i] < 10, stop: (x, b, i) => b[i].c * 0.88, onClose: true, exit: (x, b, i) => b[i].c > x.sma(5)[i], days: 10,
      rule: 'Buy the 3 pm CT close when RSI(2) is under 10. Sell on a close above the 5-day average, or after 10 sessions. Stop 12% under the entry, on a close.', grade: 'Your system, held up out of sample', ev: '194 trades since 2010, after costs: +0.61% average, 70% won.'},
    {id: 'DOWN3', name: 'Three down days', risk: 0.5, sig: (x, i) => x.dn[i] >= 3, stop: (x, b, i) => b[i].c - 3 * x.atr[i], exit: (x, b, i) => b[i].c > x.sma(5)[i], days: 10,
      rule: 'Buy the 3 pm CT close after three or more lower closes in a row. Sell on a close above the 5-day average, or after 10 sessions. Stop three daily ATRs under the entry.', grade: 'Passed on 41 years', ev: '214 trades since 2010, after costs: +0.47% average, 72% won. 1986\u20132009: +0.51%.'},
    {id: 'WEAK', name: 'Weak close', risk: 0.5, sig: (x, i) => x.ibs[i] < 0.2, stop: (x, b, i) => b[i].c - 3 * x.atr[i], exit: (x, b, i) => b[i].c > b[i - 1].h, days: 7,
      rule: 'Buy the 3 pm CT close when it is in the bottom fifth of the day\u2019s range. Sell on a close above the previous day\u2019s high, or after 7 sessions. Stop three daily ATRs under the entry.', grade: 'Passed, small edge', ev: '527 trades since 2010, after costs: +0.32% average, 72% won. 1986\u20132009: only +0.10%.'},
    {id: 'MONTH', name: 'Turn of the month', risk: 0.5, sig: (x, i) => x.eom[i], stop: (x, b, i) => b[i].c - 3 * x.atr[i], exit: () => false, days: 3,
      rule: 'Buy the 3 pm CT close on the last session of the month. Sell at the close three sessions later. Stop three daily ATRs under the entry.', grade: 'Passed on 41 years', ev: '203 trades since 2010, after costs: +0.23% average, 56% won. 1986\u20132009: +0.33%.'},
    {id: 'TREND', name: '100-day breakout', risk: 0.5, sig: (x, i, b) => b[i].c > x.sma(200)[i] && b[i].c > max(x.c.slice(i - 100, i)), stop: (x, b, i) => b[i].c - 4 * x.atrc[i], onClose: true, trail: 4, exit: () => false, days: 9999,
      rule: 'Buy a close above the highest close of the last 100 sessions, while above the 200-day average. The stop trails four average daily moves under the best close, and only a close through it counts.', grade: 'Passed out of sample', ev: '87 trades since 2010, after costs: +0.37% average, 44% won, a few big winners.'}];

  // replay one system over finished bars: the open trade, if any, and the finished ones
  function replay(s, b, x) {
    let pos = null; const done = [];
    for (let i = 200; i < b.length; i++) {
      if (pos) {
        const hit = s.onClose ? b[i].c <= pos.stop : b[i].l <= pos.stop; let px = null, why = null;
        if (hit) { px = s.onClose ? b[i].c : Math.min(b[i].o, pos.stop); why = 'stop'; } else if (s.exit(x, b, i)) { px = b[i].c; why = 'exit rule'; } else if (i - pos.i >= s.days) { px = b[i].c; why = 'time'; }
        if (px != null) { done.push({in: pos.d, out: b[i].d, entry: pos.entry, exit: px, ret: (px / pos.entry - 1) * 100, why: why}); pos = null; if (s.id === 'TREND') continue; if (s.id === 'SNAP') continue; }
        else { if (s.trail) { pos.best = Math.max(pos.best, b[i].c); pos.stop = Math.max(pos.stop, pos.best - s.trail * x.atrc[i]); } continue; }
      }
      if (s.sig(x, i, b)) pos = {i: i, d: b[i].d, entry: b[i].c, stop: s.stop(x, b, i), best: b[i].c};
    }
    return {pos: pos, done: done};
  }

  const usd = (v) => '$' + Math.round(v).toLocaleString('en-US');
  function run(inp) {   // {daily, m15, h1, px, now}
    const S = sessions(inp.daily, inp.m15, inp.h1, inp.now, inp.px), b = S.bars, x = ind(b), n = b.length - 1, last = b[n], P = S.live ? b.concat([S.live]) : b.concat([{d: next(last.d), o: inp.px, h: inp.px, l: inp.px, c: inp.px}]), xp = ind(P), p = P.length - 1, nd = P[p].d;
    const R = xp.rsi2.st[n], c0 = last.c, trig = {SNAP: c0 + R[1] - 9 * R[0], TREND: Math.max(max(x.c.slice(-100)), 0)};
    const list = SYS.map((s) => {
      const r = replay(s, b, x), o = {id: s.id, name: s.name, risk: s.risk, rule: s.rule, grade: s.grade, ev: s.ev, recent: r.done.slice(-3).reverse(), state: 'wait', near: false};
      const would = s.id === 'WEAK' && !S.live ? false : s.sig(xp, p, P);   // if the session closed at the price now
      if (r.pos) {
        o.state = r.pos.i === n && inp.now < hours(nd).open ? 'signal' : 'in'; o.entry = r.pos.entry; o.stop = r.pos.stop; o.since = r.pos.d; o.day = n - r.pos.i; o.open_pct = (inp.px / r.pos.entry - 1) * 100;
        const s5 = (x.c.slice(-4).reduce((a, v) => a + v, 0)) / 4;
        o.exit_px = s.id === 'SNAP' || s.id === 'DOWN3' ? s5 : s.id === 'WEAK' ? last.h : s.id === 'TREND' ? r.pos.stop : null;
        o.need = (o.state === 'signal' ? 'Signal at the ' + r.pos.d.slice(5).replace('-', '/') + ' close. ' : 'In the trade, session ' + o.day + ' of ' + (s.days > 99 ? 'an open-ended hold' : s.days) + '. ') + (s.id === 'TREND' ? 'Sell on a close under ' + usd(o.exit_px) : o.exit_px ? 'Sell on a close above ' + usd(o.exit_px) : 'Sell at the close of session ' + s.days);
        return o;
      }
      const stopAt = (e) => (s.id === 'SNAP' ? e * 0.88 : s.id === 'TREND' ? e - 4 * x.atrc[n] : e - 3 * x.atr[n]); let t = null;
      if (s.id === 'SNAP') { t = trig.SNAP; o.need = 'Needs a 3 pm CT close under ' + usd(t); }
      else if (s.id === 'DOWN3') { const k = x.dn[n]; t = k >= 2 ? c0 : null; o.need = k >= 2 ? 'Needs a 3 pm CT close under ' + usd(c0) + ' (' + k + ' lower closes so far)' : 'Needs ' + (3 - k) + ' more lower closes in a row (' + k + ' so far)'; }
      else if (s.id === 'WEAK') { t = S.live ? S.live.l + 0.2 * (S.live.h - S.live.l) : null; o.need = S.live ? 'Needs a 3 pm CT close under about ' + usd(t) + ', the bottom fifth of today\u2019s range' : 'Watch from the 8:30 am CT open. It depends on where the day closes in its range'; }
      else if (s.id === 'MONTH') { let e = nd; while (next(e).slice(0, 7) === e.slice(0, 7)) e = next(e); o.date = e; o.need = 'Buys at the 3 pm CT close on ' + new Date(e + 'T00:00:00Z').toLocaleDateString('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}); }
      else { const s200 = xp.sma(200)[p]; t = Math.max(trig.TREND, s200); o.need = 'Needs a 3 pm CT close above ' + usd(t); }
      o.trigger = t; o.would = would; o.near = would || (s.id === 'MONTH' && o.date === nd); const e = t && !would && s.id !== 'WEAK' ? t : inp.px; o.entry = e; o.stop = stopAt(e);
      if (would && s.id !== 'MONTH') o.need = (S.live ? 'Would trigger if the session closed now. ' : 'Would trigger if today closed at this price. ') + o.need;
      return o;
    });
    const h = hours(nd), openNow = !!S.live;
    return {setups: list, last: last, live: S.live, gap: S.gap, bars: b, session: {open_now: openNow, day: nd, opens: h.open, closes: h.close}, tech: tech(P, xp, inp.vix, inp.vixDate), avgs: {s20: xp.sma(20)[p], s50: xp.sma(50)[p], s200: xp.sma(200)[p]}, atr: x.atr[n]};
  }

  // the tested scorecard: weights from the 1988-2026 study. Trend = risk of a 5%+ drop. Bounce = 5-day edge.
  function tech(b, x, vix, vd) {
    const i = b.length - 1, c = x.c, v = c[i], s20 = x.sma(20), s50 = x.sma(50)[i], s200 = x.sma(200), ema = (k) => { const a = 2 / (k + 1); let e = c[0]; return c.map((z) => (e = z * a + e * (1 - a))); }, e12 = ema(12), e26 = ema(26), m = e12.map((z, j) => z - e26[j]); let sg = m[0]; m.forEach((z) => { sg = z * 0.2 + sg * 0.8; });
    const sd = (a) => { const u = a.reduce((p, q) => p + q, 0) / a.length; return Math.sqrt(a.reduce((p, q) => p + (q - u) * (q - u), 0) / (a.length - 1)); }, ret = c.map((z, j) => (j ? z / c[j - 1] - 1 : 0)), rv = sd(ret.slice(-20)) * Math.sqrt(252) * 100, rvy = sd(ret.slice(-252)) * Math.sqrt(252) * 100;
    const wk = []; b.forEach((z) => { const t = Date.parse(z.d + 'T00:00:00Z'), w = Math.floor((t / D + 3) / 7); if (wk.length && wk[wk.length - 1].w === w) wk[wk.length - 1].c = z.c; else wk.push({w: w, c: z.c}); }); const w10 = wk.slice(-10).reduce((a, z) => a + z.c, 0) / 10;
    const hi = max(c.slice(-20)), lo = min(c.slice(-20)), bsd = sd(c.slice(-20)), pb = (v - (s20[i] - 2 * bsd)) / (4 * bsd), pc = (a) => (a >= 0 ? '+' : '\u2212') + Math.abs(a).toFixed(1) + '%', f = (a) => Math.round(a).toLocaleString('en-US'), r14 = x.rsi14[i], r2 = x.rsi2[i], g = (q) => (q ? 1 : -1);
    const T = [['Price vs 200-day average', g(v > s200[i]), 11.7, pc((v / s200[i] - 1) * 100) + ' from ' + f(s200[i])], ['20-day high or low', v >= hi ? 1 : v <= lo ? -1 : 0, 10.4, f(lo) + ' \u2013 ' + f(hi)], ['Price vs 50-day average', g(v > s50), 10.3, pc((v / s50 - 1) * 100) + ' from ' + f(s50)], ['3-month change', g(v > c[i - 63]), 10.1, pc((v / c[i - 63] - 1) * 100)], ['RSI(14) vs 50', g(r14 > 50), 9.5, r14.toFixed(0)], ['Week vs 10-week average', g(wk[wk.length - 1].c > w10), 8.9, pc((v / w10 - 1) * 100) + ' from ' + f(w10)], ['50-day vs 200-day', g(s50 > s200[i]), 8.1, f(s50) + ' vs ' + f(s200[i])], ['200-day slope', g(s200[i] > s200[i - 20]), 7.9, pc((s200[i] / s200[i - 20] - 1) * 100) + ' in 20 days'], ['12-month change', g(v > c[i - 252]), 7.8, pc((v / c[i - 252] - 1) * 100)], ['Price vs 20-day average', g(v > s20[i]), 7.2, pc((v / s20[i] - 1) * 100) + ' from ' + f(s20[i])], ['Volatility vs its year', g(rv < rvy), 6.0, rv.toFixed(0) + '% vs ' + rvy.toFixed(0) + '%'], ['MACD vs signal', g(m[i] > sg), 2.1, f(m[i]) + ' vs ' + f(sg)]];
    const B = [['Bollinger band (20, 2)', pb < 0 ? 1 : pb > 1 ? -1 : 0, 38.1, 'band ' + f(s20[i] - 2 * bsd) + ' \u2013 ' + f(s20[i] + 2 * bsd)], ['VIX over 30 or under 13', vix ? (vix > 30 ? 1 : vix < 13 ? -1 : 0) : 0, 29.0, vix ? vix.toFixed(1) + (vd ? ' (' + +vd.slice(5, 7) + '/' + +vd.slice(8) + ' close)' : '') : 'no feed'], ['RSI(14) under 30 or over 70', r14 < 30 ? 1 : r14 > 70 ? -1 : 0, 17.9, r14.toFixed(0)], ['RSI(2) under 10 or over 90', r2 < 10 ? 1 : r2 > 90 ? -1 : 0, 15.0, r2.toFixed(0)]];
    const sc = (a) => Math.round(a.reduce((p, z) => p + z[1] * z[2], 0) / a.reduce((p, z) => p + z[2], 0) * 100);
    return {trend: sc(T), bounce: sc(B), trendRows: T, bounceRows: B};
  }
  return {run: run, sessions: sessions, ind: ind, replay: replay, SYS: SYS, tech: tech, hours: hours, next: next, isSession: isSession};
});
