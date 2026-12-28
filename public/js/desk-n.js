const TFS = [['ltf_1w', 'W'], ['ltf_1d', 'D'], ['ltf_4h', '4h'], ['ltf_1h', '1h'], ['ltf_15m', '15m']];
TFS.forEach(([id]) => dash.loader(id, {
  description: 'Reads the candle JSON out of the Crypto.com text answer and returns the candles oldest first.',
  fn: ({answer}) => {
    const s = typeof answer === 'string' ? answer : JSON.stringify(answer);
    const i = s.indexOf('{');
    if (i < 0) throw new Error('Crypto.com returned no candles: ' + s.slice(0, 120));
    const j = JSON.parse(s.slice(i));
    if (j.error) throw new Error(String(j.error.message || j.error));
    const rows = (j.data || []).map((c) => ({time: String(c.timestamp || c.t), open: Number(c.open != null ? c.open : c.o), high: Number(c.high != null ? c.high : c.h), low: Number(c.low != null ? c.low : c.l), close: Number(c.close != null ? c.close : c.c), volume: Number(c.volume != null ? c.volume : c.v)}));
    return rows.sort((a, b) => (a.time < b.time ? -1 : 1));
  }
}));

dash.calc('ltf', {
  inputs: ['ltf_1w', 'ltf_1d', 'ltf_4h', 'ltf_1h', 'ltf_15m'],
  title: 'Trend and divergence by timeframe',
  description: 'For each timeframe: close, EMA 9 and 21, RSI 14, trend (price and EMA 9 against EMA 21, or swing structure where there are too few candles), and the latest RSI divergence between the last two swing lows or highs.',
  fn: (ltf_1w, ltf_1d, ltf_4h, ltf_1h, ltf_15m) => {
    const ema = (v, n) => { const k = 2 / (n + 1); let e = v[0]; return v.map((x) => (e = x * k + e * (1 - k))); };
    const rsiS = (v, n) => { const out = v.map(() => null); if (v.length <= n) return out; let g = 0, l = 0; for (let i = 1; i <= n; i++) { const c = v[i] - v[i - 1]; g += Math.max(c, 0); l += Math.max(-c, 0); } g /= n; l /= n; out[n] = l ? 100 - 100 / (1 + g / l) : 100; for (let i = n + 1; i < v.length; i++) { const c = v[i] - v[i - 1]; g = (g * (n - 1) + Math.max(c, 0)) / n; l = (l * (n - 1) + Math.max(-c, 0)) / n; out[i] = l ? 100 - 100 / (1 + g / l) : 100; } return out; };
    const pivots = (arr, key, low, w) => { const p = []; for (let i = w; i < arr.length - 1; i++) { let ok = true; for (let k = 1; k <= w; k++) { const a = arr[i - k], b = arr[i + k]; if (b == null) { if (k === 1) ok = false; continue; } if (low ? !(arr[i][key] <= a[key] && arr[i][key] <= b[key]) : !(arr[i][key] >= a[key] && arr[i][key] >= b[key])) ok = false; } if (ok) p.push(i); } return p; };
    const sets = [['W', ltf_1w], ['D', ltf_1d], ['4h', ltf_4h], ['1h', ltf_1h], ['15m', ltf_15m]];
    return sets.map(([tf, rows]) => {
      const c = rows.map((r) => Number(r.close));
      if (c.length < 3) return {tf: tf, close: c.length ? c[c.length - 1] : null, ema9: null, ema21: null, rsi: null, trend: 'No data', structure: '', divergence: 'None', div_detail: '', bars: c.length};
      const last = c[c.length - 1];
      const e9 = c.length >= 9 ? ema(c, 9) : null, e21 = c.length >= 21 ? ema(c, 21) : null;
      const rs = rsiS(c, 14);
      const R = rows.map((r, i) => ({high: Number(r.high), low: Number(r.low), rsi: rs[i]}));
      const w = c.length >= 30 ? 2 : 1;
      const pl = pivots(R, 'low', true, w).filter((i) => R[i].rsi != null), ph = pivots(R, 'high', false, w).filter((i) => R[i].rsi != null);
      let structure = 'Range';
      const H = pivots(R, 'high', false, 1), Lw = pivots(R, 'low', true, 1);
      if (H.length >= 2 && Lw.length >= 2) {
        const hh = R[H[H.length - 1]].high > R[H[H.length - 2]].high, hl = R[Lw[Lw.length - 1]].low > R[Lw[Lw.length - 2]].low;
        structure = hh && hl ? 'Higher highs and lows' : !hh && !hl ? 'Lower highs and lows' : hh ? 'Higher high, lower low' : 'Lower high, higher low';
      }
      let trend;
      if (e21) { const a = e9[e9.length - 1], b = e21[e21.length - 1]; trend = last > b && a > b ? 'Up' : last < b && a < b ? 'Down' : 'Mixed'; }
      else trend = structure.startsWith('Higher highs') ? 'Up' : structure.startsWith('Lower highs') ? 'Down' : 'Mixed';
      let divergence = 'None', detail = '';
      const recent = (i) => i >= c.length - 12;
      if (pl.length >= 2 && recent(pl[pl.length - 1])) {
        const a = R[pl[pl.length - 2]], b = R[pl[pl.length - 1]];
        if (b.low < a.low && b.rsi > a.rsi) { divergence = 'Bullish'; detail = 'Lower low in price, higher low in RSI (' + a.rsi.toFixed(0) + ' to ' + b.rsi.toFixed(0) + ')'; }
        else if (b.low > a.low && b.rsi < a.rsi) { divergence = 'Hidden bullish'; detail = 'Higher low in price, lower low in RSI'; }
      }
      if (divergence === 'None' && ph.length >= 2 && recent(ph[ph.length - 1])) {
        const a = R[ph[ph.length - 2]], b = R[ph[ph.length - 1]];
        if (b.high > a.high && b.rsi < a.rsi) { divergence = 'Bearish'; detail = 'Higher high in price, lower high in RSI (' + a.rsi.toFixed(0) + ' to ' + b.rsi.toFixed(0) + ')'; }
        else if (b.high < a.high && b.rsi > a.rsi) { divergence = 'Hidden bearish'; detail = 'Lower high in price, higher high in RSI'; }
      }
      const rr = rs[rs.length - 1];
      return {tf: tf, close: Math.round(last), ema9: e9 ? Math.round(e9[e9.length - 1]) : null, ema21: e21 ? Math.round(e21[e21.length - 1]) : null, rsi: rr == null ? null : Math.round(rr * 10) / 10, trend: trend, structure: structure, divergence: divergence, div_detail: detail, bars: c.length};
    });
  }
});

dash.calc('range_live', { inputs: ['ltf_4h', 'live_price'], fn: (ltf_4h, live_price) => {
  const p = live_price.length ? Number(live_price[0].last) : null, w = ltf_4h.filter((r) => Number(r.time) >= Date.now() - 7 * 864e5);
  if (p == null || !w.length) return [];
  const hi = Math.max(p, ...w.map((r) => Number(r.high))), lo = Math.min(p, ...w.map((r) => Number(r.low)));
  return [{low: lo, high: hi, pos: (p - lo) / (hi - lo) * 100}];
} });

const td = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ltfRows = () => { const d = dash.data('ltf'); return d.status === 'ok' && d.data ? d.data : null; };

dash.draw('td-price', (el) => { const d = dash.data('live_price'); el.textContent = d.status === 'ok' && d.data.length ? SM.usd(d.data[0].last) : '—'; });
dash.draw('td-chg', (el) => { const d = dash.data('live_price'); if (d.status !== 'ok' || !d.data.length) { el.textContent = '—'; return; } const r = d.data[0]; el.textContent = SM.pct(r.change_24h_pct) + '% 24h · ' + SM.usd(r.low_24h) + ' – ' + SM.usd(r.high_24h); el.className = 'td-chg ' + SM.cls(r.change_24h_pct); });
dash.draw('td-range', (el) => {
  const s = dash.data('range_live');
  el.replaceChildren();
  if (s.status !== 'ok' || !s.data || !s.data.length) { el.textContent = '—'; return; }
  const r = s.data[0];
  const pos = Math.max(0, Math.min(100, r.pos));
  const lab = td('div', 'td-rlab'); lab.append(td('span', null, '7-day low ' + SM.usd(r.low)), td('span', null, Math.round(pos) + '% up the range'), td('span', null, 'high ' + SM.usd(r.high)));
  const bar = td('div', 'td-rbar'); const dot = td('span', 'td-rdot'); dot.style.left = pos + '%'; bar.appendChild(dot);
  el.append(lab, bar);
});
dash.draw('td-tf', (el) => {
  const rows = ltfRows(); el.replaceChildren();
  if (!rows) { el.textContent = '—'; return; }
  rows.forEach((r) => {
    const c = td('div', 'td-tfc ' + (r.trend === 'Up' ? 'up' : r.trend === 'Down' ? 'dn' : 'mx'));
    c.append(td('div', 'td-tfn', r.tf));
    const t = td('div', 'td-tft', (r.trend === 'Up' ? '▲ ' : r.trend === 'Down' ? '▼ ' : '◆ ') + r.trend); t.setAttribute('data-source', 'ltf'); t.setAttribute('data-field', 'trend'); t.setAttribute('data-where', 'tf=' + r.tf); c.appendChild(t);
    if (r.divergence !== 'None') c.appendChild(td('div', 'td-tfd ' + (r.divergence.indexOf('ullish') > 0 ? 'pos' : 'neg'), r.divergence + ' div'));
    el.appendChild(c);
  });
});
dash.draw('ltf-table', (tb) => {
  const d = dash.data('ltf');
  if (SM.fail(tb, d, 8, 'timeframe trends')) return;
  tb.replaceChildren();
  (d.data || []).forEach((r) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', r.tf);
    tr.appendChild(td('td', 'nw', r.tf));
    const tc = td('td', 'nw'); tc.appendChild(td('span', 'dk-pill ' + (r.trend === 'Up' ? 'pos' : r.trend === 'Down' ? 'neg' : 'neu'), r.trend)); tr.appendChild(tc);
    tr.appendChild(td('td', 'n', r.close == null ? '—' : SM.usd(r.close)));
    tr.appendChild(td('td', 'n', r.ema9 == null ? '—' : SM.usd(r.ema9)));
    tr.appendChild(td('td', 'n', r.ema21 == null ? '—' : SM.usd(r.ema21)));
    tr.appendChild(td('td', 'n' + (r.rsi != null && r.rsi < 30 ? ' neg' : r.rsi != null && r.rsi > 70 ? ' pos' : ''), r.rsi == null ? '—' : r.rsi.toFixed(1)));
    tr.appendChild(td('td', 'w', r.structure));
    const dc = td('td', 'w'); if (r.divergence !== 'None') { dc.appendChild(td('b', r.divergence.indexOf('ullish') > 0 ? 'pos' : 'neg', r.divergence)); dc.appendChild(document.createElement('br')); dc.appendChild(document.createTextNode(r.div_detail)); } else dc.textContent = 'None'; tr.appendChild(dc);
    tb.appendChild(tr);
  });
});
dash.draw('ltf-sum', (el) => {
  const rows = ltfRows(); if (!rows) { el.textContent = '—'; return; }
  const up = rows.filter((r) => r.trend === 'Up').map((r) => r.tf), dn = rows.filter((r) => r.trend === 'Down').map((r) => r.tf);
  const dv = rows.filter((r) => r.divergence !== 'None').map((r) => r.tf + ' ' + r.divergence.toLowerCase());
  el.textContent = 'Up on ' + (up.length ? up.join(', ') : 'none') + '; down on ' + (dn.length ? dn.join(', ') : 'none') + '. Divergences: ' + (dv.length ? dv.join(', ') : 'none') + '.';
});
dash.draw('t-bal', (el) => { const d = dash.data('balanced_price'); el.textContent = d.status === 'ok' && d.data.length ? SM.usd(d.data[0].balanced_price) : '—'; });
dash.draw('t-bal-sub', (el) => {
  const d = dash.data('balanced_price'), lp = dash.data('live_price');
  if (d.status !== 'ok' || !d.data.length) { el.textContent = '—'; return; }
  const b = d.data[0]; const p = lp.status === 'ok' && lp.data.length ? lp.data[0].last : null;
  el.textContent = (p ? 'Price ' + SM.pct((p / b.balanced_price - 1) * 100) + '% above · ' : '') + b.source + ', ' + SM.fmtDay(SM.parse(b.date)) + ((n) => (n > 7 ? ' (' + n + ' days old)' : ''))(Math.floor((Date.now() - Date.parse(b.date)) / 864e5));
});
