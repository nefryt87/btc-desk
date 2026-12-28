// desk-acct.js: live Hyperliquid account card (equity, positions, orders, stop check).
dash.draw('acct', (el) => {
  const d = dash.data('hl_account');
  if (d.status !== 'ok') { if (!el.children.length) el.textContent = d.status === 'error' ? 'Account could not be loaded.' : 'Loading account…'; return; }
  el.replaceChildren();
  const f0 = d3.format(',.0f'), f2 = d3.format(',.2f');
  const eq = d.data.find((r) => r.kind === 'equity');
  const pos = d.data.filter((r) => r.kind === 'position');
  const ords = d.data.filter((r) => r.kind === 'order');
  const head = document.createElement('div'); head.className = 'acct-head';
  const risk = eq ? eq.value * 0.01 : null;
  head.innerHTML = '<div><div class="acct-k">Equity</div><div class="acct-v">$' + (eq ? f0(eq.value) : '—') + '</div></div>' +
    '<div><div class="acct-k">1% risk</div><div class="acct-v">$' + (risk ? f0(risk) : '—') + '</div></div>' +
    '<div><div class="acct-k">Open positions</div><div class="acct-v">' + pos.length + '</div></div>';
  el.appendChild(head);
  if (!pos.length) { const p = document.createElement('p'); p.className = 'dk-note'; p.textContent = 'Flat: no open positions.'; el.appendChild(p); }
  pos.forEach((p) => {
    const lev = eq && eq.value ? Math.abs(p.value) / eq.value : null;
    const row = document.createElement('div'); row.className = 'acct-pos';
    const side = p.size > 0 ? 'Long' : 'Short';
    row.innerHTML = '<b class="' + (p.size > 0 ? 'pos' : 'neg') + '">' + side + ' ' + Math.abs(p.size) + ' ' + p.coin.replace('xyz:', '') + '</b>' +
      '<span>entry ' + f2(p.entry) + '</span><span class="' + (p.upnl >= 0 ? 'pos' : 'neg') + '">' + (p.upnl >= 0 ? '+' : '−') + '$' + f0(Math.abs(p.upnl)) + '</span>' +
      '<span>liq ' + (p.liq ? f2(p.liq) : '—') + '</span><span>' + (lev ? lev.toFixed(1) + 'x' : '') + '</span>' +
      '<span class="' + (p.has_stop ? 'pos' : 'neg') + '">' + (p.has_stop ? 'stop ' + f2(p.stop_px) + (p.stop_loss ? ' (−$' + f0(p.stop_loss) + ' from entry)' : ' (no loss)') : p.stop_cover ? 'STOP COVERS ONLY ' + Math.round(p.stop_cover * 100) + '%' : 'NO STOP') + '</span>';
    el.appendChild(row);
  });
  if (ords.length) {
    const h = document.createElement('div'); h.className = 'acct-k'; h.style.marginTop = '10px'; h.textContent = 'Open orders'; el.appendChild(h);
    ords.forEach((o) => { const r = document.createElement('div'); r.className = 'acct-ord'; r.textContent = o.side + ' ' + o.size + ' ' + o.coin.replace('xyz:', '') + ' · ' + o.type + (o.trigger ? ' @ trigger ' + f2(o.trigger) : ' @ ' + f2(o.price)); el.appendChild(r); });
  }
});
