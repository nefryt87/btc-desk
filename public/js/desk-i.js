dash.calc('liq_now', { inputs: ['liq_saved', 'liq_levels', 'live_price'], title: 'Liquidation levels in use', description: 'The levels last pasted from CoinGlass on this page if there are any, otherwise the Dec 1 snapshot, with distance from the live price.', fn: (liq_saved, liq_levels, live_price) => {
  const p = live_price.length ? Number(live_price[0].last) : null;
  let rows = [];
  const age = (t) => (Date.now() - Date.parse(t)) / 864e5;
  const doc = liq_saved.length ? liq_saved[0] : null;
  if (doc && doc.rows) { try { rows = typeof doc.rows === 'string' ? JSON.parse(doc.rows) : doc.rows; } catch (e) { rows = []; } }
  const days = age(rows.length ? doc.saved_at : '2026-12-01T18:53:00Z'), stale = !(days <= 3);
  const from = (rows.length ? 'pasted ' + (doc.captured_at || '') : 'snapshot Dec 1, 12:53 pm CT') + (stale ? ', ' + (days ? Math.floor(days) + ' days old: ' : '') + 'too old to use, left out of the auto plan' : '');
  if (!rows.length) rows = liq_levels;
  return rows.map((r) => ({price: Math.round(Number(r.price)), kind: r.kind, usd_m: Number(r.usd_m), side: r.kind === 'short' ? 'Short liquidations (above)' : 'Long liquidations (below)', distance_pct: p == null ? Number(r.distance_pct) : Math.round((Number(r.price) / p - 1) * 1000) / 10, from: from, stale: stale}));
} });
dash.calc('liq_totals', { inputs: ['liq_now'], title: 'Liquidation totals by side', description: 'Sum of the listed short clusters and long clusters, in $M.', fn: (liq_now) => [{shorts_m: Math.round(liq_now.filter((r) => r.kind === 'short').reduce((s, r) => s + r.usd_m, 0) * 10) / 10, longs_m: Math.round(liq_now.filter((r) => r.kind === 'long').reduce((s, r) => s + r.usd_m, 0) * 10) / 10}] });
const liqT = () => { const d = dash.data('liq_totals'); return d.status === 'ok' && d.data && d.data.length ? d.data[0] : null; };
dash.draw('liq-shorts', (el) => { const r = liqT(); el.textContent = r ? String(r.shorts_m) : '—'; });
dash.draw('liq-longs', (el) => { const r = liqT(); el.textContent = r ? String(r.longs_m) : '—'; });
dash.draw('liq-asof', (el) => { const d = dash.data('liq_now'); el.textContent = d.status === 'ok' && d.data && d.data.length ? d.data[0].from : '—'; });
dash.draw('liq-chart', (el) => {
  const d = dash.data('liq_now'); if (!SM.ok(el, d, 'liquidation levels') || !d.data) return;
  el.replaceChildren();
  const lp = dash.data('live_price'); const price = lp.status === 'ok' && lp.data.length ? Number(lp.data[0].last) : null;
  const rows = d.data.slice().sort((a, b) => b.price - a.price);
  if (!rows.length) { el.textContent = 'No levels saved yet.'; return; }
  const W = Math.max(300, el.clientWidth || 600), rowH = 30, m = {l: 74, r: 70, t: 8, b: 8};
  const items = []; let placed = false;
  rows.forEach((r) => { if (price != null && !placed && r.price < price) { items.push({now: true}); placed = true; } items.push(r); });
  if (price != null && !placed) items.push({now: true});
  const H = m.t + m.b + items.length * rowH;
  const mx = d3.max(rows, (r) => r.usd_m) || 1;
  const x = d3.scaleLinear().domain([0, mx]).range([0, W - m.l - m.r]);
  const svg = SM.svg(el, W, H, 'Estimated liquidation clusters by price: short liquidations above the live price, long liquidations below');
  const tip = SM.tip(el);
  items.forEach((r, i) => {
    const cy = m.t + i * rowH + rowH / 2;
    if (r.now) { svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', cy).attr('y2', cy).style('stroke', 'var(--color-accent)').style('stroke-width', 2).style('stroke-dasharray', '5,4'); svg.append('text').attr('x', 0).attr('y', cy - 5).text('Live ' + SM.usd(price)).style('fill', 'var(--color-accent)').style('font-weight', 600); return; }
    const c = r.kind === 'short' ? 'var(--color-bad)' : 'var(--color-ok)';
    const g = svg.append('g').on('pointermove', (e) => tip.show(e, [SM.usd(r.price) + ' · ' + r.side, '$' + r.usd_m + 'M estimated', SM.pct(r.distance_pct) + '% from the live price'])).on('pointerleave', () => tip.hide());
    g.append('text').attr('x', m.l - 10).attr('y', cy + 4).attr('text-anchor', 'end').text(SM.usd(r.price)).style('fill', 'var(--color-fg)').style('font-weight', 600).attr('data-source', 'liq_now').attr('data-field', 'price').attr('data-where', 'price=' + r.price);
    g.append('rect').attr('x', m.l).attr('y', cy - rowH * 0.32).attr('width', Math.max(3, x(r.usd_m))).attr('height', rowH * 0.64).attr('rx', 4).style('fill', c).style('fill-opacity', 0.35 + 0.6 * (r.usd_m / mx)).attr('data-source', 'liq_now').attr('data-field', 'usd_m').attr('data-where', 'price=' + r.price);
    g.append('text').attr('x', m.l + Math.max(3, x(r.usd_m)) + 8).attr('y', cy + 4).text('$' + r.usd_m + 'M · ' + SM.pct(r.distance_pct) + '%').style('fill', 'var(--color-fg)').attr('data-source', 'liq_now').attr('data-field', 'usd_m').attr('data-where', 'price=' + r.price);
  });
});
const LIQ = {
  parse(text) {
    const out = []; const re = /(\d{1,3}(?:,\d{3})+|\d{4,6})(?:\.\d+)?\s+\$?([\d.]+)\s*([KMB])\s*\$?\s*([+\-−–])\s*([\d.]+)\s*%/g;
    let m;
    while ((m = re.exec(String(text))) !== null) {
      const price = Number(m[1].replace(/,/g, '')); let size = Number(m[2]);
      if (m[3] === 'B') size *= 1000; if (m[3] === 'K') size /= 1000;
      const neg = m[4] !== '+';
      if (price > 1000 && size > 0) out.push({price: price, usd_m: Math.round(size * 10) / 10, kind: neg ? 'long' : 'short', distance_pct: (neg ? -1 : 1) * Number(m[5])});
    }
    return out;
  },
  show(id) { document.querySelectorAll('.liq-msg').forEach((p) => { p.hidden = p.getAttribute('data-msg') !== id; }); }
};
document.querySelectorAll('[data-act="liq-open"]').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('.liq-panel').forEach((p) => { p.hidden = !p.hidden; }); }));
document.querySelectorAll('[data-act="liq-save"]').forEach((b) => b.addEventListener('click', async () => {
  const ta = document.querySelector('.liq-input'); const rows = LIQ.parse(ta ? ta.value : '');
  if (rows.length < 2) { LIQ.show('none'); return; }
  b.disabled = true; LIQ.show('saving');
  try {
    const db = await claude.use('db'); if (!db) throw new Error('no db');
    const now = new Date();
    const stamp = now.toLocaleString('en-US', {timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' CT';
    await db.doc('data/liq/latest').set({rows: JSON.stringify(rows), captured_at: stamp, count: rows.length, saved_at: now.toISOString()});
    LIQ.show('saved'); if (ta) ta.value = '';
    dash.refresh('liq_saved');
  } catch (e) { LIQ.show('failed'); }
  b.disabled = false;
}));
