dash.calc('tech_live', { inputs: ['vwap_1d', 'vwap_4h', 'live_price'], title: 'Live technicals and range', description: 'Daily EMA 10 and RSI 14 from the daily Crypto.com candles the feed returns (about 16), and the 7-day range high and low from 4h candles.', fn: (vwap_1d, vwap_4h, live_price) => {
  const d = vwap_1d.filter((r) => Number(r.close) > 0); const h = vwap_4h.filter((r) => Number(r.high) > 0);
  if (d.length < 15 || !h.length) return [];
  const c = d.map((r) => Number(r.close));
  const k = 2 / 11; let ema = c.slice(0, 10).reduce((a, b) => a + b, 0) / 10; for (let i = 10; i < c.length; i++) ema = c[i] * k + ema * (1 - k);
  let g = 0, l = 0; for (let i = 1; i <= 14; i++) { const ch = c[i] - c[i - 1]; g += Math.max(ch, 0); l += Math.max(-ch, 0); } g /= 14; l /= 14;
  for (let i = 15; i < c.length; i++) { const ch = c[i] - c[i - 1]; g = (g * 13 + Math.max(ch, 0)) / 14; l = (l * 13 + Math.max(-ch, 0)) / 14; }
  const rsi = l ? 100 - 100 / (1 + g / l) : 100;
  const last = Date.parse(h[h.length - 1].timestamp); const wk = h.filter((r) => Date.parse(r.timestamp) > last - 7 * 86400000);
  const p = live_price.length ? Number(live_price[0].last) : c[c.length - 1];
  return [{ema10d: Math.round(ema), rsi14d: Math.round(rsi * 10) / 10, range_high: Math.round(d3.max(wk, (r) => Number(r.high))), range_low: Math.round(d3.min(wk, (r) => Number(r.low))), price: Math.round(p)}];
} });
dash.calc('auto_plan', { inputs: ['tech_live', 'vwaps', 'liq_now', 'confluence_days', 'events'], title: 'Auto trade ideas from live levels', description: 'Four if-then setups rebuilt on every load from the 7-day range, the VWAPs and the liquidation bands, sized at the risk you set, each matched to the next day the seasonal calendar favors.', fn: (tech_live, vwaps, liq_all, confluence_days, events) => {
  if (!tech_live.length) return [];
  const liq_now = liq_all.filter((r) => !r.stale);   // week-old liquidation bands are gone from the book
  const t = tech_live[0], p = t.price, hi = t.range_high, lo = t.range_low;
  const risk = Number((dash.params() || {}).risk) || 95;
  const r100 = (v) => Math.round(v / 100) * 100;
  const lv = vwaps.map((r) => ({px: Number(r.level), name: r.label + ' VWAP'})).concat(liq_now.map((r) => ({px: r.price, name: (r.kind === 'short' ? 'short' : 'long') + ' liquidations $' + r.usd_m + 'M', kind: r.kind, m: r.usd_m}))).concat([{px: lo, name: '7-day low'}, {px: hi, name: '7-day high'}]);
  const below = lv.filter((x) => x.px < p * 0.998).sort((a, b) => b.px - a.px), above = lv.filter((x) => x.px > p * 1.002).sort((a, b) => a.px - b.px);
  const today = new Date().toISOString().slice(0, 10);
  const days = confluence_days.filter((r) => r.date >= today).slice(0, 7);
  const evs = events.filter((e) => e.date >= today && e.date <= (days.length ? days[days.length - 1].date : today));
  const fmtD = (s) => SM.fmtDayW(SM.parse(s));
  const pick = (up) => { const x = days.find((r) => (up ? Number(r.season_points) > 0 : Number(r.season_points) < 0)); return x ? fmtD(x.date) + (up ? ' (leans up)' : ' (leans down)') : 'Any day: no seasonal edge this week'; };
  const ev = evs.length ? '; half size into ' + evs.map((e) => e.event + ' ' + fmtD(e.date)).join(', ') : '';
  const out = [];
  const add = (id, side, setup, trigger, entry, stop, t1, t2, best, live) => {
    entry = r100(entry); stop = r100(stop); t1 = r100(t1); t2 = r100(t2);
    const rk = Math.abs(entry - stop); if (!rk) return;
    if (Math.abs(t1 - entry) > Math.abs(t2 - entry)) [t1, t2] = [t2, t1];   // nearest target first
    const dist = (entry / p - 1) * 100;
    const status = live ? (Math.abs(dist) <= 0.35 ? 'At the entry now: check the 1h candle' : 'Waiting: entry ' + Math.abs(dist).toFixed(1) + '% ' + (dist > 0 ? 'above' : 'below')) : 'Wait for the 4h close';
    out.push({id: id, side: side, setup: setup, trigger: trigger, entry: entry, stop: stop, t1: t1, t2: t2, rr_t1: Math.round(Math.abs(t1 - entry) / rk * 10) / 10, rr_t2: Math.round(Math.abs(t2 - entry) / rk * 10) / 10, size_btc: Math.round(risk / rk * 1000) / 1000, risk_usd: Math.round(risk), best: best + ev, status: status});
  };
  if (below.length) { const s = below[0], n = below[1]; let stop = n ? n.px * 0.9975 : s.px * 0.985; stop = Math.min(s.px * 0.992, Math.max(s.px * 0.975, stop)); const t1 = above.length ? above[0].px : hi; add('A1', 'Long', 'Hold of nearest support', '1h holds ' + SM.usd(r100(s.px)) + ' (' + s.name + ')', s.px, stop, t1, Math.max(hi, t1 * 1.01), pick(true), true); }
  if (hi > p * 1.004) { const sb = liq_now.filter((r) => r.kind === 'short' && r.price >= hi && r.price <= hi * 1.015).map((r) => r.price); const top = Math.max(hi, ...sb); const tg = vwaps.map((r) => Number(r.level)).filter((v) => v < hi * 0.99).sort((a, b) => b - a); const lb = liq_now.filter((r) => r.kind === 'long').sort((a, b) => b.usd_m - a.usd_m); add('A2', 'Short', 'Range-top rejection', 'Wick into ' + SM.usd(r100(hi * 0.988)) + '–' + SM.usd(r100(hi)) + ' fails, 1h closes back under', hi * 0.99, top * 1.005, tg.length ? Math.min(tg[tg.length - 1], p * 0.995) : p * 0.99, lb.length ? Math.min(lb[0].price, lo) : lo, pick(false), true); }
  { const lb = liq_now.filter((r) => r.kind === 'long' && r.price < lo * 0.995).sort((a, b) => b.usd_m - a.usd_m); add('B1', 'Short', 'Range breakdown', '4h close under ' + SM.usd(r100(lo)) + ', short the retest', lo * 1.002, lo * 1.018, lb.length ? Math.min(lb[0].price, lo * 0.985) : lo * 0.97, lo * 0.95, pick(false), false); }
  { const sb = liq_now.filter((r) => r.kind === 'short' && r.price > hi * 1.005).sort((a, b) => b.usd_m - a.usd_m); add('B2', 'Long', 'Range breakout', '4h close over ' + SM.usd(r100(hi)) + ', buy the retest', hi * 1.002, hi * 0.985, sb.length ? Math.max(sb[0].price, hi * 1.025) : hi * 1.035, hi * 1.06, pick(true), false); }
  return out;
} });
dash.calc('auto_days', { inputs: ['confluence_days', 'events', 'auto_plan'], title: 'Auto day plan', description: 'The next seven days of the seasonal calendar, each matched to the setup it favors.', fn: (confluence_days, events, auto_plan) => {
  const today = new Date().toISOString().slice(0, 10);
  const id = (k) => auto_plan.find((r) => r.id === k);
  return confluence_days.filter((r) => r.date >= today).slice(0, 7).map((r) => {
    const v = Number(r.season_points), e = events.filter((x) => x.date === r.date).map((x) => x.event).join('; ');
    const L = id('A1'), S = id('A2');
    let act = v > 0 ? (L ? 'Lean up: favor A1, the long at ' + SM.usd(L.entry) : 'Lean up: favor longs at support') : v < 0 ? (S ? 'Lean down: favor A2, the short at ' + SM.usd(S.entry) : 'Lean down: favor shorts on bounces') : 'Mixed: trade only the range edges';
    if (e) act += '. Half size into the event; trade the candle after it.';
    return {date: r.date, points: v, bias: r.bias, event: e, action: act, reasons: r.reasons};
  });
} });
const TL = () => { const d = dash.data('tech_live'); return d.status === 'ok' && d.data && d.data.length ? d.data[0] : null; };
[['tl-ema', 'ema10d', SM.usd], ['tl-rsi', 'rsi14d', (v) => v.toFixed(1)], ['tl-hi', 'range_high', SM.usd], ['tl-lo', 'range_low', SM.usd]].forEach(([n, f, fmt]) => dash.draw(n, (el) => { const r = TL(); el.textContent = r ? fmt(r[f]) : '—'; }));
dash.draw('tl-ema-d', (el) => { const r = TL(); el.textContent = r ? 'Price ' + SM.pct((r.price / r.ema10d - 1) * 100) + '% vs it' : '—'; el.className = 'sub ' + (r ? SM.cls(r.price - r.ema10d) : ''); });
dash.draw('tl-rsi-d', (el) => { const r = TL(); el.textContent = r ? (r.rsi14d < 30 ? 'Oversold' : r.rsi14d > 70 ? 'Overbought' : 'Neutral zone') : '—'; });
dash.draw('auto-days', (el) => {
  const d = dash.data('auto_days'); if (!SM.ok(el, d, 'day plan') || !d.data) return; el.replaceChildren();
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  d.data.forEach((r) => {
    const v = r.points, card = mk('div', 'wk-day ' + (v > 0 ? 'wk-up' : v < 0 ? 'wk-dn' : 'wk-mx'));
    const head = mk('div', 'wk-head'); head.append(mk('div', 'wk-date', SM.fmtDayW(SM.parse(r.date))));
    const pill = mk('span', 'dk-pill ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : 'neu'), r.bias + ' ' + (v > 0 ? '+' : '') + v);
    pill.setAttribute('data-source', 'auto_days'); pill.setAttribute('data-field', 'points'); pill.setAttribute('data-where', 'date=' + r.date);
    head.append(pill); card.append(head);
    if (r.event) card.append(mk('div', 'wk-ev', r.event));
    if (r.reasons) card.append(mk('div', 'wk-why', 'Seasonal: ' + r.reasons));
    const ac = mk('div', 'wk-act'); ac.append(mk('span', 'wk-lab', 'Do '), document.createTextNode(r.action)); card.append(ac);
    el.appendChild(card);
  });
});
dash.draw('auto-ideas', (tb) => {
  const d = dash.data('auto_plan'); if (SM.fail(tb, d, 9, 'auto ideas')) return; tb.replaceChildren();
  (d.data || []).forEach((r) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', r.id);
    const td = (txt, cls) => { const c = document.createElement('td'); c.textContent = txt; if (cls) c.className = cls; tr.appendChild(c); return c; };
    td('RANGE-' + r.id, 'nw');
    const sc = td('', 'nw'); const sp = document.createElement('span'); sp.className = 'dk-pill ' + (r.side === 'Long' ? 'pos' : 'neg'); sp.textContent = r.side; sc.appendChild(sp);
    const st = td('', 'w'); const b = document.createElement('b'); b.textContent = r.setup; st.append(b, document.createElement('br'), document.createTextNode(r.trigger));
    td(SM.usd(r.entry), 'n'); td(SM.usd(r.stop), 'n neg'); td(SM.usd(r.t1) + ' / ' + SM.usd(r.t2), 'n pos'); td(r.rr_t1 + 'R / ' + r.rr_t2 + 'R', 'n'); td(r.size_btc + ' BTC · $' + r.risk_usd, 'n'); td(r.best, 'w');
    const s = td('', 'w'); const pl = document.createElement('span'); pl.className = 'dk-pill ' + (/^At the entry/.test(r.status) ? 'pos' : 'neu'); pl.style.whiteSpace = 'normal'; pl.textContent = r.status; s.appendChild(pl);
    tb.appendChild(tr);
  });
});
dash.draw('upd-time', (el) => { el.textContent = window.__dkUpd ? 'Updated ' + window.__dkUpd : 'Live data loads when the page opens'; });
dash.draw('risk-input', (el) => { if (document.activeElement !== el) el.value = String((dash.params() || {}).risk || 95); });
document.querySelectorAll('[data-act="update-all"]').forEach((b) => b.addEventListener('click', () => {
  ['live_price', 'vwap_1h', 'vwap_4h', 'vwap_1d', 'liq_saved'].forEach((s) => { try { dash.refresh(s); } catch (e) {} });
  window.__dkUpd = new Date().toLocaleTimeString('en-US', {timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit'}) + ' CT';
  dash.draw('upd-time');
}));
document.querySelectorAll('.risk-in').forEach((el) => el.addEventListener('change', () => { const v = Number(el.value); if (v > 0 && v < 100000) dash.setParams({risk: Math.round(v)}); }));
