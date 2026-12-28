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

dash.calc('setups_live', {
  inputs: ['ltf', 'ltf_4h', 'live_price', 'vwaps', 'confluence_days', 'balanced_price'],
  title: 'Live setups and their conditions',
  description: 'Four setups built from the 7-day 4h range, the VWAPs and the balanced price; each condition is checked against the live price, the timeframe trends and RSI divergences, and the day\'s seasonal points.',
  fn: (ltf, ltf_4h, live_price, vwaps, confluence_days, balanced_price) => {
    const p = live_price.length ? Number(live_price[0].last) : null;
    if (p == null || ltf_4h.length < 10) return [];
    const T = (tf) => ltf.find((r) => r.tf === tf) || {};
    const closed = ltf_4h.slice(0, -1), win = closed.slice(-42);
    const hi = Math.max(...win.map((r) => Number(r.high))), lo = Math.min(...win.map((r) => Number(r.low)));
    // A breakout is judged against the 42 candles before the signal candle. A range that includes the signal candle can never be broken by its own close.
    const rng = (j) => { const w = closed.slice(Math.max(0, j - 42), j); return {hi: Math.max(...w.map((r) => Number(r.high))), lo: Math.min(...w.map((r) => Number(r.low)))}; };
    let brkUp = null, brkDn = null;
    if (closed.length > 45) for (let j = closed.length - 3; j < closed.length; j++) { const w = rng(j), c = Number(closed[j].close); if (!brkUp && c > w.hi) brkUp = w.hi; if (!brkDn && c < w.lo) brkDn = w.lo; }
    if (brkUp && Number(closed[closed.length - 1].close) <= brkUp) brkUp = null;   // fell back inside: failed
    if (brkDn && Number(closed[closed.length - 1].close) >= brkDn) brkDn = null;
    const bHi = brkUp || hi, bLo = brkDn || lo;
    const swept = closed.slice(-6).some((r) => Number(r.low) <= lo * 1.002);
    const V = (k) => { const r = vwaps.find((x) => x.vwap === k); return r ? Number(r.level) : null; };
    const vw = ['daily', 'weekly', 'monthly', 'anchored_nov21', 'prev_month'].map(V).filter((x) => x != null);
    const above = vw.filter((x) => x > p), below = vw.filter((x) => x < p);
    const today = new Date().toISOString().slice(0, 10);
    const btcDay = new Date(today + 'T00:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) + ' BTC day';   // BTC days are UTC days: each starts 6 pm Central the evening before
    const cd = confluence_days.find((r) => r.date === today); const sp = cd ? Number(cd.season_points) : 0;
    const bp = balanced_price.length ? Number(balanced_price[0].balanced_price) : null;
    const r100 = (x) => Math.round(x / 100) * 100;
    const res = Math.min(...[hi].concat(above));
    // a rejection: one of the last three closed 4h candles reached the level and the latest one closed back under it
    const rejected = closed.slice(-3).some((r) => Number(r.high) >= res * 0.998) && Number(closed[closed.length - 1].close) < res;
    const mk = (id, side, name, entry, stop, t1, t2, need, conds) => {
      const met = conds.filter((c) => c.ok).length, reqOk = conds.filter((c) => c.req).every((c) => c.ok);
      const risk = Math.abs(entry - stop);
      return {id: id, side: side, setup: name, entry: r100(entry), stop: r100(stop), t1: r100(t1), t2: r100(t2), rr_t1: Math.round(Math.abs(t1 - entry) / risk * 10) / 10, rr_t2: Math.round(Math.abs(t2 - entry) / risk * 10) / 10,
        met: met, total: conds.length, need: need, armed: reqOk && met >= need, ready: reqOk && met >= need && Math.abs(entry / p - 1) <= 0.005, checks: conds.map((c) => (c.ok ? '1' : '0') + (c.req ? '!' : '') + c.text).join('|'), dist_pct: Math.round((entry / p - 1) * 1000) / 10};
    };
    const d = T('D'), h4 = T('4h'), h1 = T('1h'), m15 = T('15m');
    const out = [
      mk('L1', 'Long', 'Sweep and reclaim of the range low', lo * 1.006, lo * 0.985, Math.min(...vw.filter((x) => x > lo * 1.01).concat([(lo + hi) / 2])), hi, 3, [
        {req: true, ok: p <= lo * 1.02 || swept, text: 'Price within 2% of the 7-day low ($' + r100(lo).toLocaleString('en-US') + ') or swept it in the last 24h'},
        {ok: m15.trend === 'Up', text: '15m trend up (the reclaim)'},
        {ok: h1.trend === 'Up' || h1.divergence === 'Bullish', text: '1h trend up or bullish divergence'},
        {ok: h4.divergence === 'Bullish' || h1.divergence === 'Bullish', text: 'Bullish RSI divergence on 4h or 1h'},
        {ok: sp >= 0, text: 'Seasonal day not leaning down (' + btcDay + ' ' + (sp > 0 ? '+' : '') + sp + ')'}]),
      mk('L2', 'Long', 'Breakout above the range', bHi * 1.003, bHi * 0.98, bHi * 1.04, bHi * 1.08, 4, [
        {req: true, ok: !!brkUp, text: '4h close above the prior 7-day high in the last 3 candles ($' + r100(bHi).toLocaleString('en-US') + ')'},
        {ok: h4.trend === 'Up', text: '4h trend up'},
        {ok: h1.trend === 'Up', text: '1h trend up'},
        {ok: V('weekly') != null && p > V('weekly'), text: 'Price above the weekly VWAP'},
        {ok: h4.divergence !== 'Bearish', text: 'No bearish divergence on 4h'}]),
      mk('S1', 'Short', 'Failed bounce into VWAP or range high', res * 0.997, res * 1.015, Math.max(...below.filter((x) => x < res * 0.985).concat([(lo + hi) / 2 < res * 0.985 ? (lo + hi) / 2 : (res + lo) / 2])), lo, 5, [
        {req: true, ok: p >= res * 0.985 && p <= res * 1.002, text: 'Price within 1.5% under resistance ($' + r100(res).toLocaleString('en-US') + ')'},
        {req: true, ok: rejected, text: 'A 4h candle reached it in the last 12h and the latest closed back under'},
        {req: true, ok: (p - lo) / (hi - lo) >= 0.5, text: 'Price in the upper half of the 7-day range'},
        {ok: m15.trend === 'Down', text: '15m trend down'},
        {ok: h1.divergence === 'Bearish' || h4.divergence === 'Bearish', text: 'Bearish RSI divergence on 1h or 4h'},
        {ok: d.trend === 'Down', text: 'Daily trend down'},
        {ok: sp <= 0, text: 'Seasonal day not leaning up (' + btcDay + ' ' + (sp > 0 ? '+' : '') + sp + ')'}]),
      mk('S2', 'Short', 'Breakdown below the range', bLo * 0.997, bLo * 1.02, bLo * 0.96, bp && bp < bLo * 0.96 ? bp : bLo * 0.92, 4, [
        {req: true, ok: !!brkDn, text: '4h close below the prior 7-day low in the last 3 candles ($' + r100(bLo).toLocaleString('en-US') + ')'},
        {ok: h4.trend === 'Down', text: '4h trend down'},
        {ok: h1.trend === 'Down', text: '1h trend down'},
        {ok: below.length === 0, text: 'Price under every VWAP'},
        {ok: h4.divergence !== 'Bullish', text: 'No bullish divergence on 4h'}])
    ];
    out.push({id: 'range', side: '', setup: '7-day range', entry: r100(lo), stop: r100(hi), t1: 0, t2: 0, rr_t1: 0, rr_t2: 0, met: 0, total: 0, need: 0, armed: false, ready: false, checks: '', dist_pct: Math.round(((p - lo) / (hi - lo)) * 1000) / 10});
    return out;
  }
});

const td = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ltfRows = () => { const d = dash.data('ltf'); return d.status === 'ok' && d.data ? d.data : null; };

dash.draw('td-price', (el) => { const d = dash.data('live_price'); el.textContent = d.status === 'ok' && d.data.length ? SM.usd(d.data[0].last) : '—'; });
dash.draw('td-chg', (el) => { const d = dash.data('live_price'); if (d.status !== 'ok' || !d.data.length) { el.textContent = '—'; return; } const r = d.data[0]; el.textContent = SM.pct(r.change_24h_pct) + '% 24h · ' + SM.usd(r.low_24h) + ' – ' + SM.usd(r.high_24h); el.className = 'td-chg ' + SM.cls(r.change_24h_pct); });
dash.draw('td-range', (el) => {
  const s = dash.data('setups_live'), lp = dash.data('live_price');
  el.replaceChildren();
  if (s.status !== 'ok' || !s.data || !s.data.length || lp.status !== 'ok' || !lp.data.length) { el.textContent = '—'; return; }
  const r = s.data.find((x) => x.id === 'range'); if (!r) { el.textContent = '—'; return; }
  const pos = Math.max(0, Math.min(100, r.dist_pct));
  const lab = td('div', 'td-rlab'); lab.append(td('span', null, '7-day low ' + SM.usd(r.entry)), td('span', null, Math.round(pos) + '% up the range'), td('span', null, 'high ' + SM.usd(r.stop)));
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
dash.draw('td-setups', (el) => {
  const s = dash.data('setups_live'); el.replaceChildren();
  if (s.status !== 'ok' || !s.data) { el.textContent = s.status === 'error' ? 'The live setups could not be built.' : '—'; return; }
  const list = s.data.filter((x) => x.id !== 'range').sort((a, b) => (b.ready - a.ready) || (b.armed - a.armed) || (b.met / b.need - a.met / a.need));
  if (!list.length) { el.textContent = 'Waiting for live candles.'; return; }
  list.forEach((r) => {
    const card = td('div', 'td-card ' + (r.side === 'Long' ? 'long' : 'short') + (r.ready ? ' ready' : ''));
    const head = td('div', 'td-chead');
    head.append(td('span', 'dk-pill ' + (r.side === 'Long' ? 'pos' : 'neg'), 'SCAN-' + r.id + ' · ' + r.side), td('span', 'td-cname', r.setup));
    const st = td('span', 'td-cstat ' + (r.ready ? 'pos' : 'neu'), r.ready ? 'READY' : r.armed ? 'ARMED · wait for ' + SM.usd(r.entry) : r.met + ' / ' + r.total + ' met · need ' + r.need);
    st.setAttribute('data-source', 'setups_live'); st.setAttribute('data-field', 'met'); st.setAttribute('data-where', 'id=' + r.id);
    head.appendChild(st); card.appendChild(head);
    const lv = td('div', 'td-levels');
    [['Entry', r.entry, ''], ['Stop', r.stop, 'neg'], ['T1', r.t1, 'pos'], ['T2', r.t2, 'pos']].forEach(([k, v, c]) => { const b = td('div', 'td-lv'); b.append(td('div', 'td-lk', k), td('div', 'td-lvv ' + c, SM.usd(v))); lv.appendChild(b); });
    const rr = td('div', 'td-lv'); rr.append(td('div', 'td-lk', 'R:R'), td('div', 'td-lvv', r.rr_t1 + 'R / ' + r.rr_t2 + 'R')); lv.appendChild(rr);
    const ds = td('div', 'td-lv'); ds.append(td('div', 'td-lk', 'From price'), td('div', 'td-lvv', SM.pct(r.dist_pct) + '%')); lv.appendChild(ds);
    card.appendChild(lv);
    const ul = td('ul', 'td-checks');
    r.checks.split('|').forEach((c) => { const ok = c[0] === '1', req = c[1] === '!'; const li = td('li', ok ? 'ok' : 'no', (ok ? '✓ ' : '✗ ') + c.slice(req ? 2 : 1) + (req ? '  (required)' : '')); ul.appendChild(li); });
    card.appendChild(ul);
    el.appendChild(card);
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
