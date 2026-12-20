const YT = { rows() { const d = dash.data('ytd'); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; }, get(name) { const r = YT.rows(); return r ? r.find((x) => x.asset === name) : null; }, mark(el, asset, field) { el.setAttribute('data-source', 'ytd'); el.setAttribute('data-field', field); el.setAttribute('data-where', 'asset=' + encodeURIComponent(asset)); return el; }, cf: (v) => (v == null ? '—' : v.toFixed(2)) };
const ytdVal = (el, asset, field, fmt) => { const r = YT.get(asset); el.replaceChildren(); if (!r || r[field] == null) { el.textContent = '—'; return; } const s = YT.mark(document.createElement('span'), asset, field); s.textContent = fmt(r[field]); if (field === 'ytd_pct') s.className = r[field] >= 0 ? 'pos' : 'neg'; el.appendChild(s); };
dash.draw('ytd-btc', (el) => ytdVal(el, 'Bitcoin', 'ytd_pct', (v) => SM.pct(v) + '%'));
dash.draw('ytd-spx', (el) => ytdVal(el, 'S&P 500', 'ytd_pct', (v) => SM.pct(v) + '%'));
dash.draw('ytd-ndx', (el) => ytdVal(el, 'Nasdaq-100 (XYZ100)', 'ytd_pct', (v) => SM.pct(v) + '%'));
dash.draw('ytd-btc-spx', (el) => ytdVal(el, 'Bitcoin', 'corr_spx_90d', YT.cf));
dash.draw('ytd-eth-btc', (el) => ytdVal(el, 'Ether', 'corr_btc_90d', YT.cf));
dash.draw('ytd-top', (el) => { const r = YT.rows(); el.replaceChildren(); if (!r || !r.length) { el.textContent = '—'; return; } const s = YT.mark(document.createElement('span'), r[0].asset, 'ytd_pct'); s.textContent = SM.pct(r[0].ytd_pct) + '%'; s.className = 'pos'; el.append(document.createTextNode(r[0].asset + ' '), s); });
dash.draw('ytd-chart', (el) => {
  const d = dash.data('ytd');
  if (d.status !== 'ok' || !Array.isArray(d.data) || !d.data.length) { el.replaceChildren(); el.textContent = d.status === 'error' ? 'The year-to-date figures could not be loaded.' : '—'; return; }
  el.replaceChildren();
  const rows = d.data, W = Math.max(300, el.clientWidth || 600), narrow = W < 520;
  const m = {l: narrow ? 118 : 160, r: 58, t: 6, b: 6}, bh = 24, H = m.t + m.b + rows.length * bh;
  const ext = d3.extent(rows, (r) => r.ytd_pct); const x = d3.scaleLinear().domain([Math.min(0, ext[0]), Math.max(0, ext[1])]).nice().range([m.l, W - m.r]);
  const svg = SM.svg(el, W, H, 'Year-to-date return by market, sorted from best to worst');
  svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)');
  const tip = SM.tip(el);
  rows.forEach((r, i) => {
    const y = m.t + i * bh, v = r.ytd_pct, pos = v >= 0, btc = r.asset === 'Bitcoin';
    const g = svg.append('g').on('pointermove', (e) => tip.show(e, [r.asset + ' · ' + r.group, 'YTD ' + SM.pct(v) + '% · from YTD high ' + SM.pct(r.from_ytd_high_pct) + '%', 'Corr to BTC 90d ' + YT.cf(r.corr_btc_90d) + ' · to S&P 90d ' + YT.cf(r.corr_spx_90d), r.source + (r.partial_year_since ? ' · since ' + r.partial_year_since : '')])).on('pointerleave', () => tip.hide());
    g.append('rect').attr('x', 0).attr('y', y).attr('width', W).attr('height', bh).style('fill', 'transparent');
    g.append('text').attr('x', m.l - 8).attr('y', y + bh / 2 + 4).attr('text-anchor', 'end').text(narrow ? r.asset.replace(' (XYZ100)', '').replace('Hyperliquid (HYPE)', 'HYPE').replace('Strategy (MSTR)', 'MSTR').replace('US dollar (broad)', 'US dollar') : r.asset).style('fill', btc ? 'var(--color-accent)' : 'var(--color-fg)').style('font-weight', btc ? 700 : 400);
    g.append('rect').attr('x', Math.min(x(0), x(v))).attr('y', y + 4).attr('width', Math.max(2, Math.abs(x(v) - x(0)))).attr('height', bh - 8).attr('rx', 3)
      .style('fill', btc ? 'var(--color-accent)' : pos ? 'var(--color-ok)' : 'var(--color-bad)').style('fill-opacity', btc ? 1 : 0.8)
      .attr('data-source', 'ytd').attr('data-field', 'ytd_pct').attr('data-where', 'asset=' + encodeURIComponent(r.asset));
    g.append('text').attr('x', pos ? x(v) + 5 : x(0) + 5).attr('y', y + bh / 2 + 4).text(SM.pct(v) + '%').style('fill', 'var(--color-fg)').style('font-weight', 600).style('font-size', '12px')
      .attr('data-source', 'ytd').attr('data-field', 'ytd_pct').attr('data-where', 'asset=' + encodeURIComponent(r.asset));
  });
});
dash.draw('ytd-table', (tb) => {
  const d = dash.data('ytd'); if (SM.fail(tb, d, 8, 'year-to-date table')) return;
  tb.replaceChildren();
  const corrCell = (v) => { const td = document.createElement('td'); td.className = 'n'; td.textContent = YT.cf(v); if (v != null && Math.abs(v) >= 0.6) td.style.fontWeight = '700'; if (v != null && v < 0) td.classList.add('neg'); return td; };
  d.data.forEach((r) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', encodeURIComponent(r.asset));
    const a = document.createElement('td'); a.className = 'nw'; a.textContent = r.asset + (r.partial_year_since ? ' *' : ''); if (r.asset === 'Bitcoin') a.style.color = 'var(--color-accent)';
    const g = document.createElement('td'); g.className = 'nw'; g.textContent = r.group;
    const y = document.createElement('td'); y.className = 'n ' + (r.ytd_pct >= 0 ? 'pos' : 'neg'); y.textContent = SM.pct(r.ytd_pct) + '%'; y.style.fontWeight = '600';
    const h = document.createElement('td'); h.className = 'n'; h.textContent = SM.pct(r.from_ytd_high_pct) + '%';
    tr.append(a, g, y, h, corrCell(r.corr_btc_90d), corrCell(r.corr_spx_90d), corrCell(r.corr_btc_ytd), corrCell(r.corr_spx_ytd));
    tb.appendChild(tr);
  });
});
