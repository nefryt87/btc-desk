// signal-engine.js: the tested signals outside the plan. Pure functions, shared by the page, plan_status.py and the tests.
// 20-day breakout (paper): long when a daily candle closes above the highest high of the 20 days before it. Stop 2 x ATR(14) under the entry.
// Exit on a daily close under the lowest low of the 10 days before it. Candles: {t, o, h, l, c}, oldest first, closed ones only.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SignalEngine = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = 864e5, COST = 0.0011, FUND = 0.0003, PAPER0 = Date.UTC(2026, 11, 28);   // paper scoring starts with the Dec 28 candle
  const hi = (k) => Math.max.apply(null, k.map((x) => x.h)), lo = (k) => Math.min.apply(null, k.map((x) => x.l));
  function atr(k) {   // Wilder ATR(14) at every candle
    let a = 0; return k.map((x, i) => { if (!i) return null; const p = k[i - 1].c, tr = Math.max(x.h - x.l, Math.abs(x.h - p), Math.abs(x.l - p)); a = i <= 14 ? a + tr / 14 : (a * 13 + tr) / 14; return i >= 14 ? a : null; });
  }
  function breakout(all, now, px) {
    const k = all.filter((x) => x.t + D <= now), n = k.length; if (n < 40) return null;
    const a = atr(k), paper = []; let pos = null;
    for (let i = 21; i < n; i++) {
      if (pos) {
        let x = null; if (k[i].l <= pos.stop) x = Math.min(k[i].o, pos.stop); else if (k[i].c < lo(k.slice(i - 10, i))) x = k[i].c;
        if (x != null) { if (pos.t >= PAPER0) paper.push({entry: pos.entry, exit: x, t: pos.t, out: k[i].t, r: ((x / pos.entry - 1 - COST - FUND * (i - pos.i)) * pos.entry) / (pos.entry - pos.stop)}); pos = null; }
        else continue;
        continue;
      }
      if (k[i].c > hi(k.slice(i - 20, i))) pos = {i: i, t: k[i].t, entry: k[i].c, stop: k[i].c - 2 * a[i]};
    }
    const trigger = hi(k.slice(-20)), exit = lo(k.slice(-10)), A = a[n - 1];
    const fresh = pos && pos.i === n - 1;   // yesterday's close gave the signal
    return {state: pos ? (fresh ? 'signal' : 'in') : 'wait', trigger: trigger, away: (trigger / px - 1) * 100, exit: exit, atr: A,
      entry: pos ? pos.entry : trigger, stop: pos ? pos.stop : trigger - 2 * A, since: pos ? pos.t : null, open_r: pos ? (px - pos.entry) / (pos.entry - pos.stop) : null, paper: paper, is_paper: !!(pos && pos.t >= PAPER0)};
  }
  // size for a fixed share of equity at risk
  const size = (eq, pct, entry, stop) => (entry > stop ? eq * pct / 100 / (entry - stop) : 0);
  return {breakout: breakout, atr: atr, size: size, PAPER0: PAPER0};
});
