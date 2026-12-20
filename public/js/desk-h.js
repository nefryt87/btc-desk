dash.loader('vwap_1h', { description: 'Reads the JSON candles out of the Crypto.com text answer and sorts them oldest first.', fn: ({answer}) => { const s = typeof answer === 'string' ? answer : JSON.stringify(answer); const i = s.indexOf('{'); if (i < 0) throw new Error('Crypto.com returned no candles: ' + s.slice(0, 120)); const j = JSON.parse(s.slice(i)); if (j.error) throw new Error(String(j.error.message || j.error)); const arr = Array.isArray(j.data) ? j.data : j.result && Array.isArray(j.result.data) ? j.result.data : []; if (!arr.length) throw new Error('Crypto.com returned an empty candle list'); return arr.map((k) => ({timestamp: typeof k.t === 'number' ? new Date(k.t).toISOString() : String(k.timestamp), open: Number(k.open != null ? k.open : k.o), high: Number(k.high != null ? k.high : k.h), low: Number(k.low != null ? k.low : k.l), close: Number(k.close != null ? k.close : k.c), volume: Number(k.volume != null ? k.volume : k.v)})).sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)); } });
dash.loader('vwap_4h', { description: 'Reads the JSON candles out of the Crypto.com text answer and sorts them oldest first.', fn: ({answer}) => { const s = typeof answer === 'string' ? answer : JSON.stringify(answer); const i = s.indexOf('{'); if (i < 0) throw new Error('Crypto.com returned no candles: ' + s.slice(0, 120)); const j = JSON.parse(s.slice(i)); if (j.error) throw new Error(String(j.error.message || j.error)); const arr = Array.isArray(j.data) ? j.data : j.result && Array.isArray(j.result.data) ? j.result.data : []; if (!arr.length) throw new Error('Crypto.com returned an empty candle list'); return arr.map((k) => ({timestamp: typeof k.t === 'number' ? new Date(k.t).toISOString() : String(k.timestamp), open: Number(k.open != null ? k.open : k.o), high: Number(k.high != null ? k.high : k.h), low: Number(k.low != null ? k.low : k.l), close: Number(k.close != null ? k.close : k.c), volume: Number(k.volume != null ? k.volume : k.v)})).sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)); } });
dash.loader('vwap_1d', { description: 'Reads the JSON candles out of the Crypto.com text answer and sorts them oldest first.', fn: ({answer}) => { const s = typeof answer === 'string' ? answer : JSON.stringify(answer); const i = s.indexOf('{'); if (i < 0) throw new Error('Crypto.com returned no candles: ' + s.slice(0, 120)); const j = JSON.parse(s.slice(i)); if (j.error) throw new Error(String(j.error.message || j.error)); const arr = Array.isArray(j.data) ? j.data : j.result && Array.isArray(j.result.data) ? j.result.data : []; if (!arr.length) throw new Error('Crypto.com returned an empty candle list'); return arr.map((k) => ({timestamp: typeof k.t === 'number' ? new Date(k.t).toISOString() : String(k.timestamp), open: Number(k.open != null ? k.open : k.o), high: Number(k.high != null ? k.high : k.h), low: Number(k.low != null ? k.low : k.l), close: Number(k.close != null ? k.close : k.c), volume: Number(k.volume != null ? k.volume : k.v)})).sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)); } });
dash.calc('vwaps', { inputs: ['vwap_1h', 'vwap_4h', 'vwap_1d', 'live_price'], title: 'BTC VWAPs against the live price', description: 'Volume-weighted average of each candle\'s typical price, (high + low + close) / 3, from each anchor to now, with the live price\'s distance from it.', fn: (vwap_1h, vwap_4h, vwap_1d, live_price) => {
  const T = (r) => Date.parse(r.timestamp);
  const ok = (rows) => rows.filter((r) => Number(r.volume) > 0 && !isNaN(T(r)));
  const h1 = ok(vwap_1h), h4 = ok(vwap_4h), d1 = ok(vwap_1d);
  if (!h1.length) return [];
  const now = new Date(T(h1[h1.length - 1]));
  const Y = now.getUTCFullYear(), M = now.getUTCMonth();
  const day = Date.UTC(Y, M, now.getUTCDate());
  const week = day - ((now.getUTCDay() + 6) % 7) * 86400000;
  const month = Date.UTC(Y, M, 1), prevMonth = Date.UTC(Y, M - 1, 1);
  const lowBar = d1.length ? d1.reduce((m, r) => (Number(r.low) < Number(m.low) ? r : m), d1[0]) : null;
  const anchor = lowBar ? Date.UTC(new Date(T(lowBar)).getUTCFullYear(), new Date(T(lowBar)).getUTCMonth(), new Date(T(lowBar)).getUTCDate()) : Date.UTC(2026, 11, 5);
  const anchorLab = new Date(anchor).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const p = live_price.length ? Number(live_price[0].last) : Number(h1[h1.length - 1].close);
  const monthSet = h4.length && T(h4[0]) <= month ? [h4, '4h'] : [d1, '1D'];
  const defs = [
    ['daily', 'Daily (UTC session)', h1, '1h', day, null],
    ['weekly', 'Weekly (from Monday)', h4, '4h', week, null],
    ['monthly', 'Monthly (from the 1st)', monthSet[0], monthSet[1], month, null],
    ['anchored_nov21', 'Anchored at the ' + anchorLab + ' low (lowest of the last 50 days)', d1, '1D', anchor, null],
    ['prev_month', 'Last month, full', d1, '1D', prevMonth, month]
  ];
  const out = [];
  defs.forEach(([key, label, rows, tf, a, b]) => {
    const s = rows.filter((r) => T(r) >= a && (b == null || T(r) < b));
    const v = s.reduce((x, r) => x + Number(r.volume), 0);
    if (!v) return;
    const lvl = s.reduce((x, r) => x + (Number(r.high) + Number(r.low) + Number(r.close)) / 3 * Number(r.volume), 0) / v;
    out.push({vwap: key, label: label, level: Math.round(lvl), since: new Date(a).toISOString().slice(0, 10), candles: tf, bars: s.length, complete: rows.length > 0 && T(rows[0]) <= a, distance_pct: Math.round((p / lvl - 1) * 1000) / 10, side: p >= lvl ? 'above' : 'below', price: Math.round(p)});
  });
  return out;
} });
dash.calc('vwap_above', { inputs: ['vwaps'], title: 'VWAPs under the price', description: 'How many of the VWAPs the live price is above.', fn: (vwaps) => vwaps.filter((r) => r.side === 'above').length });
const VW = { row(key) { const d = dash.data('vwaps'); return d.status === 'ok' && d.data ? d.data.find((r) => r.vwap === key) : null; }, mark(el, key, field) { el.setAttribute('data-source', 'vwaps'); el.setAttribute('data-field', field); el.setAttribute('data-where', 'vwap=' + key); return el; } };
['daily', 'weekly', 'monthly', 'anchored_nov21', 'prev_month'].forEach((key) => {
  dash.draw('vw-' + key, (el) => { const r = VW.row(key); el.textContent = r ? SM.usd(r.level) : '—'; });
  dash.draw('vw-' + key + '-d', (el) => {
    const r = VW.row(key); el.replaceChildren();
    if (!r) { el.textContent = '—'; el.className = 'sub'; return; }
    const n = VW.mark(document.createElement('span'), key, 'distance_pct'); n.textContent = SM.pct(r.distance_pct) + '%';
    el.append(n, document.createTextNode(r.side === 'above' ? ' · price above' : ' · price below'));
    el.className = 'sub ' + (r.side === 'above' ? 'pos' : 'neg');
  });
});
dash.draw('vw-count', (el) => { const d = dash.data('vwap_above'); el.textContent = d.status === 'ok' && d.data != null ? String(d.data) : '—'; });
const vwNear = (el, side) => {
  const d = dash.data('vwaps'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = '—'; return; }
  const c = d.data.filter((r) => r.side === (side === 'sup' ? 'above' : 'below')).sort((a, b) => (side === 'sup' ? b.level - a.level : a.level - b.level))[0];
  if (!c) { el.textContent = side === 'sup' ? 'none (price is under all five)' : 'none (price is over all five)'; return; }
  const n = VW.mark(document.createElement('span'), c.vwap, 'level'); n.textContent = SM.usd(c.level);
  el.append(n, document.createTextNode(' (' + c.label.toLowerCase() + ')'));
};
dash.draw('vw-sup', (el) => vwNear(el, 'sup'));
dash.draw('vw-res', (el) => vwNear(el, 'res'));
dash.draw('vw-ladder', (el) => {
  const d = dash.data('vwaps');
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.replaceChildren(); el.textContent = d.status === 'error' ? 'The VWAPs could not be loaded.' : '—'; return; }
  el.replaceChildren();
  const rows = d.data, p = rows[0].price;
  const lo = Math.min(p, d3.min(rows, (r) => r.level)), hi = Math.max(p, d3.max(rows, (r) => r.level));
  const pad = (hi - lo) * 0.08 || 500;
  const W = Math.max(300, el.clientWidth || 600), H = 150, m = {l: 16, r: 16, t: 44, b: 44};
  const x = d3.scaleLinear().domain([lo - pad, hi + pad]).range([m.l, W - m.r]);
  const svg = SM.svg(el, W, H, 'BTC VWAP levels on a price line, with the live price marked');
  const yLine = H / 2;
  svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yLine).attr('y2', yLine).style('stroke', 'var(--cds-chart-axis)').style('stroke-width', 2);
  const tip = SM.tip(el);
  const sorted = rows.slice().sort((a, b) => a.level - b.level);
  const _vr = (k) => { const d = dash.data('vwaps'); const r = d.status === 'ok' && d.data ? d.data.find((x) => x.vwap === k) : null; return r; }; const _md = (iso, o) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', Object.assign({timeZone: 'UTC'}, o)) : '');
  const short = { daily: 'Day', weekly: 'Week', monthly: 'Month', anchored_nov21: _md((_vr('anchored_nov21') || {}).since, {month: 'short', day: 'numeric'}) || 'Low', prev_month: _md((_vr('prev_month') || {}).since, {month: 'short'}) || 'Last month' };
  sorted.forEach((r, i) => {
    const xx = x(r.level), up = i % 2 === 0;
    const col = r.side === 'above' ? 'var(--color-ok)' : 'var(--color-bad)';
    svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', yLine - 12).attr('y2', yLine + 12).style('stroke', col).style('stroke-width', 3)
      .attr('data-source', 'vwaps').attr('data-field', 'level').attr('data-where', 'vwap=' + r.vwap)
      .on('pointermove', (e) => tip.show(e, [r.label, SM.usd(r.level) + ' · price ' + SM.pct(r.distance_pct) + '%', 'From ' + r.since + ', ' + r.bars + ' × ' + r.candles + ' candles'])).on('pointerleave', () => tip.hide());
    const ty = up ? yLine - 20 : yLine + 30;
    const t = svg.append('text').attr('x', xx).attr('y', ty).attr('text-anchor', 'middle').style('fill', 'var(--color-fg)').style('font-size', '11.5px');
    t.append('tspan').attr('x', xx).attr('dy', 0).text(short[r.vwap] || r.vwap).style('fill', 'var(--cds-text-secondary)');
    t.append('tspan').attr('x', xx).attr('dy', up ? -13 : 13).text(SM.usdk(r.level)).style('font-weight', 600);
  });
  svg.append('circle').attr('cx', x(p)).attr('cy', yLine).attr('r', 7).style('fill', 'var(--color-accent)').style('stroke', '#0a0e14').style('stroke-width', 2);
  svg.append('text').attr('x', Math.min(W - m.r - 4, Math.max(m.l + 4, x(p)))).attr('y', H - 4).attr('text-anchor', x(p) > W - 80 ? 'end' : x(p) < 80 ? 'start' : 'middle').text('Live ' + SM.usd(p)).style('fill', 'var(--color-accent)').style('font-weight', 600).style('font-size', '12px');
});
dash.calc('trade_live', { inputs: ['week_trades', 'live_price'], title: 'Trade ideas against the live price', description: 'For each BTC idea, the live Crypto.com price against its entry and first target. XYZ100 has no live feed on this page.', fn: (week_trades, live_price) => {
  const p = live_price.length ? Number(live_price[0].last) : null;
  return week_trades.map((r) => {
    const mkt = r.market || 'BTC';
    if (mkt !== 'BTC') return {id: r.id, distance_pct: null, state: 'Check ' + mkt + ' on Hyperliquid: ' + r.status, tone: 'wait'};
    if (p == null || r.side === 'Manage') return {id: r.id, distance_pct: null, state: r.status, tone: /no stop/i.test(r.status) ? 'off' : 'wait'};
    const e = Number(r.entry), t1 = Number(r.t1), long = r.side === 'Long';
    const dist = Math.round((e / p - 1) * 1000) / 10;
    let state = '', tone = 'wait';
    if (long ? p >= t1 : p <= t1) { state = 'Price is past T1: missed it, do not chase'; tone = 'off'; }
    else if (Math.abs(dist) <= 0.4) { state = 'At the entry now: check the trigger candle'; tone = 'live'; }
    else { state = 'Waiting: entry is ' + Math.abs(dist).toFixed(1) + '% ' + (dist > 0 ? 'above' : 'below') + ' the price'; }
    return {id: r.id, distance_pct: dist, state: state, tone: tone};
  });
} });
