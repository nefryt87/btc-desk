dash.calc('playbook_live', {
  inputs: ['zones_live', 'live_price', 'balanced_price', 'vwaps', 'setups_live', 'roadmap'],
  title: 'Live if-then playbook',
  description: 'Five if-then trades rebuilt on every load from the levels nearest the live price: confluence zones, the live VWAPs and the 7-day range, merged when they sit within 1% of each other, with the balanced price as the deep target. Timing follows the seasonal roadmap: longs are favored in a Long phase, shorts in any other phase.',
  fn: (zones_live, live_price, balanced_price, vwaps, setups_live, roadmap) => {
    const p = live_price.length ? Number(live_price[0].last) : null;
    if (p == null) return [];
    const lv = zones_live.filter((r) => r.side !== 'now' && r.mid != null).map((r) => ({name: 'zone ' + r.zone, mid: Number(r.mid), w: Number(r.strength) || 1}));
    const VN = {daily: 'daily VWAP', weekly: 'weekly VWAP', monthly: 'monthly VWAP', anchored_nov21: 'crash-low anchored VWAP', prev_month: 'last month VWAP'};
    vwaps.forEach((r) => { if (r.level != null) lv.push({name: VN[r.vwap] || r.vwap + ' VWAP', mid: Number(r.level), w: 1}); });
    const rg = setups_live.find((r) => r.id === 'range');
    if (rg) { lv.push({name: '7-day low', mid: Number(rg.entry), w: 1}); lv.push({name: '7-day high', mid: Number(rg.stop), w: 1}); }
    lv.sort((a, b) => a.mid - b.mid);
    const z = [];
    lv.forEach((l) => { const g = z[z.length - 1]; if (g && l.mid / g.hi - 1 <= 0.01) { g.names.push(l.name); g.hi = l.mid; g.sum += l.mid; g.n += 1; g.strength += l.w; } else z.push({names: [l.name], lo: l.mid, hi: l.mid, sum: l.mid, n: 1, strength: l.w}); });
    z.forEach((g) => { g.mid = g.sum / g.n; g.zone = g.names.join(' + '); });
    const best = (arr) => { if (!arr.length) return null; const f = arr[0]; return arr.filter((r) => Math.abs(r.mid / f.mid - 1) <= 0.04).sort((a, b) => b.strength - a.strength)[0]; };
    const below = z.filter((r) => r.mid < p * 0.98 && r.mid > p * 0.8).sort((a, b) => b.mid - a.mid);
    const above = z.filter((r) => r.mid > p * 1.02 && r.mid < p * 1.2).sort((a, b) => a.mid - b.mid);
    const s1 = best(below), r1 = best(above);
    const s2 = s1 ? (z.filter((r) => r.mid < s1.mid * 0.97).sort((a, b) => b.mid - a.mid)[0] || null) : null;
    const r2 = r1 ? (z.filter((r) => r.mid > r1.mid * 1.03).sort((a, b) => a.mid - b.mid)[0] || null) : null;
    const bp = balanced_price.length ? Number(balanced_price[0].balanced_price) : null;
    const r100 = (v) => Math.round(v / 100) * 100;
    const usd = (v) => '$' + r100(v).toLocaleString('en-US');
    const today = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
    const ph = roadmap.find((r) => r.start <= today && today <= r.end) || null;
    const nextLong = roadmap.find((r) => r.start > today && /^Long/.test(r.bias)) || null;
    const shortWin = !(ph && /^Long/.test(ph.bias));
    const out = [];
    const add = (id, side, cond, then, entry, stop, t1, t2, when, kill) => {
      const risk = Math.abs(entry - stop);
      const dist = Math.round((entry / p - 1) * 1000) / 10;
      const favored = side === 'Short' ? shortWin : !shortWin;
      out.push({id: id, side: side, if: cond, then: then, entry: r100(entry), stop: r100(stop), t1: r100(t1), t2: r100(t2),
        rr_t1: Math.round(Math.abs(t1 - entry) / risk * 10) / 10, rr_t2: Math.round(Math.abs(t2 - entry) / risk * 10) / 10,
        when: (favored ? 'Favored now' + (ph ? ' (' + ph.dates + ')' : '') : side === 'Long' ? (nextLong ? 'Better from ' + nextLong.dates : 'Not in a long phase') : 'Not favored in a long phase') + ' · ' + (Math.abs(dist) <= 1 ? 'at the trigger' : Math.abs(dist) + '% ' + (dist > 0 ? 'above' : 'below') + ' price'),
        kill: kill, distance_pct: dist});
    };
    if (r1) add('P1', 'Short', 'Price bounces into ' + r1.zone + ' (' + usd(r1.mid) + ', strength ' + r1.strength + ') and a 1h candle closes back under it', 'Short the rejection, a third at a time', r1.mid * 0.997, r1.mid * 1.02, Math.min(p, r1.mid * 0.96), s1 ? s1.mid : p * 0.94, '', 'a 4h close above ' + usd(r1.mid * 1.02));
    if (s1) add('P2', 'Long', 'Price sweeps ' + s1.zone + ' (' + usd(s1.mid) + ', strength ' + s1.strength + ') and a 4h candle closes back above it', 'Buy the reclaim, a third at a time', s1.mid * 1.005, s1.mid * 0.975, Math.max(p, s1.mid * 1.04), r1 ? r1.mid : p * 1.08, '', 'a 4h close below ' + usd(s1.mid * 0.975));
    if (s1) add('P3', 'Short', 'A 4h candle closes below ' + s1.zone + ' (' + usd(s1.mid) + ') and the retest from below fails', 'Short the failed retest', s1.mid * 0.995, s1.mid * 1.02, s2 ? s2.mid : s1.mid * 0.94, bp && bp < (s2 ? s2.mid : s1.mid) ? Math.max(bp, (s2 ? s2.mid : s1.mid) * 0.9) : (s2 ? s2.mid * 0.96 : s1.mid * 0.9), '', 'a 4h close back above ' + usd(s1.mid * 1.02));
    if (r1) add('P4', 'Long', 'A 4h candle closes above ' + r1.zone + ' (' + usd(r1.mid) + ') and the retest holds', 'Buy the hold of the breakout', r1.mid * 1.003, r1.mid * 0.98, r2 ? r2.mid : r1.mid * 1.05, r2 ? r2.mid * 1.03 : r1.mid * 1.1, '', 'a 4h close back below ' + usd(r1.mid * 0.98));
    const deep = s2 || (bp ? {zone: 'Balanced price', mid: bp, strength: 1} : null);
    if (deep && s1) add('P5', 'Long', 'Capitulation wick into ' + deep.zone + ' (' + usd(deep.mid) + ') that closes the day well off the low', 'Buy a small first piece; add only on a higher low', deep.mid * 1.01, deep.mid * 0.96, s1.mid, r1 ? r1.mid : s1.mid * 1.08, '', 'a daily close below ' + usd(deep.mid * 0.96));
    return out;
  }
});

dash.draw('playbook-live', (tb) => {
  const d = dash.data('playbook_live');
  if (SM.fail(tb, d, 9, 'playbook')) return;
  SM.rows(tb, d.data, [{k: 'id', c: 'nw'}, {k: 'side', c: 'nw', cls: (r) => (r.side === 'Long' ? 'pos' : 'neg')}, {k: 'if', c: 'w'}, {k: 'then', c: 'w'},
    {f: (r) => SM.usd(r.entry), c: 'n'}, {f: (r) => SM.usd(r.stop), c: 'n neg'}, {f: (r) => SM.usd(r.t1) + ' / ' + SM.usd(r.t2), c: 'n pos'},
    {f: (r) => r.rr_t1 + 'R / ' + r.rr_t2 + 'R', c: 'n'}, {f: (r) => r.when + '. Invalid on ' + r.kill + '.', c: 'w'}]);
});
