// desk-plan.js: draws "Trades now", the risk check, the two-market snapshot and the plan review. All numbers come from plan-engine.js.
dash.calc('plan_now', {
  inputs: ['plan_rules', 'market', 'hl_account', 'valuation'],
  fn: (plan_rules, market, acct, valuation) => {
    const g = (k) => acct.find((r) => r.kind === k), real = valuation.find((r) => r.slug === 'realized');
    return PlanEngine.evaluate({rules: plan_rules[0], market: market[0], now: Date.now(), realized: real ? Number(real.value) : null,
      account: {equity: g('equity') ? g('equity').value : 0, pnl: g('pnl') || null, positions: acct.filter((r) => r.kind === 'position')}});
  }
});
(function () {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const usd = (v) => (v == null ? '—' : '$' + d3.format(',.0f')(v));
  const now = (box, what) => { const d = dash.data('plan_now'); if (d.status === 'ok' && d.data) return d.data; if (!box.children.length || d.status === 'error') box.textContent = d.status === 'error' ? 'Couldn\'t load the ' + what + ' from Hyperliquid. Trying again in a few seconds.' : 'Loading…'; return null; };
  const LAB = {go: ['Enter now', 'go'], open: ['Open', 'go'], blocked: ['Blocked', 'warn'], wait: ['Waiting', 'wait'], later: ['Not open yet', 'later'], missed: ['Missed', 'later'], off: ['Off', 'later'], done: ['Ended', 'later']};

  dash.draw('pn-call', (box) => {
    const p = now(box, 'plan'); if (!p) return;
    box.replaceChildren(); box.className = 'pn-call ' + p.tone;
    box.append(el('b', null, p.call));
    box.append(el('span', null, (p.phase ? 'Phase: ' + p.phase.name + '. ' : '') + (p.next_event ? 'Next event: ' + p.next_event.label.replace(/^the /, '') + ', ' + p.next_event.at_ct + '.' : '')));
  });

  dash.draw('pn-guard', (box) => {
    const p = now(box, 'risk check'); if (!p) return;
    box.replaceChildren();
    p.guard.forEach((g) => { const c = el('div', 'pn-g ' + (g.ok ? 'ok' : 'bad')); c.append(el('div', 'pn-gl', (g.ok ? '✓ ' : '✗ ') + g.label), el('div', 'pn-gv', g.value)); if (g.note) c.append(el('div', 'pn-gn', g.note)); box.append(c); });
  });

  dash.draw('pn-trades', (box) => {
    const p = now(box, 'trades'); if (!p) return;
    const openIds = new Set(Array.from(box.querySelectorAll('details[open]')).map((d) => d.dataset.id));
    box.replaceChildren();
    const order = {open: 0, go: 1, blocked: 2, wait: 3, missed: 4, later: 5, off: 6, done: 7};
    p.trades.slice().sort((a, b) => (order[a.state] - order[b.state]) || (b.core - a.core) || (a.starts - b.starts)).forEach((t) => {
      if (t.state === 'done') return;
      const [lab, cls] = LAB[t.state], s = t.setup, c = el('article', 'pn-t ' + cls + ' ' + (t.side === 'Long' ? 'long' : 'short'));
      const h = el('div', 'pn-th'); h.append(el('h3', null, t.name), el('span', 'pn-st ' + cls, lab)); c.append(h);
      c.append(el('div', 'pn-tm', t.id + ' · ' + t.side + ' ' + t.market + ' · ' + t.window + (t.core ? ' · core trade' : ' · optional')));
      c.append(el('p', 'pn-need', t.need));
      const g = el('div', 'pn-lv'), put = (k, v, k2) => { const b = el('div'); b.append(el('div', 'pn-k', k), el('div', 'pn-v ' + (k2 || ''), v)); g.append(b); };
      put('Entry', usd(s.entry)); put('Stop', usd(s.stop) + ' (' + s.stopPct.toFixed(1) + '%)', 'neg');
      if (s.t1) { put('Target 1', usd(s.t1), 'pos'); put('Target 2', usd(s.t2), 'pos'); }
      put('Size', d3.format('.3~f')(Number(s.size.toFixed(3))) + ' ' + t.unit); put('Risk', usd(s.risk) + ' (' + t.risk_pct + '%)'); put('Leverage', s.lev.toFixed(1) + 'x', s.lev > 3 ? 'neg' : '');
      const far = t.state === 'later', note = t.projected || far ? el('div', 'pn-proj', 'Example at today\'s prices. Use the numbers shown when it says Enter now.') : null;
      if (!far) { c.append(g); if (note) c.append(note); }
      const d = el('details', 'pn-d'); d.dataset.id = t.id; d.open = openIds.has(t.id); d.append(el('summary', null, far ? 'Example numbers, trigger and exit' : 'Trigger, exit and reason')); if (far) d.append(g, note);
      const ul = el('ul'); t.checks.forEach((k) => ul.append(el('li', k[0] ? 'ok' : 'no', (k[0] ? '✓ ' : '○ ') + k[1]))); d.append(ul);
      d.append(el('p', null, 'Exit: ' + t.exit), el('p', null, 'Cancel if: ' + t.kill + '.'), el('p', null, 'Why it\'s here: ' + t.why)); c.append(d);
      box.append(c);
    });
  });

  dash.draw('pn-mkts', (box) => {
    const p = now(box, 'market levels'); if (!p) return;
    box.replaceChildren();
    [['BTC', 'Bitcoin'], ['XYZ100', 'Nasdaq (XYZ100)']].forEach(([k, name]) => {
      const m = p.market[k], c = el('div', 'pn-m'), h = el('div', 'pn-mh');
      h.append(el('span', 'pn-mn', name), el('span', 'pn-mp', usd(m.px)), el('span', m.chg24 >= 0 ? 'pos' : 'neg', SM.pct(m.chg24) + '% 24h')); c.append(h);
      const bar = el('div', 'pn-bar'), dot = el('i'); dot.style.left = Math.max(0, Math.min(100, m.rangePct)) + '%'; bar.append(dot); c.append(bar);
      const r = el('div', 'pn-r'); r.append(el('span', null, usd(m.lo7)), el('span', null, m.rangePct + '% up the 7-day range'), el('span', null, usd(m.hi7))); c.append(r);
      const ul = el('ul', 'pn-l'); let done = false;
      const here = () => { const li = el('li', 'here'); li.append(el('span', null, 'Price now'), el('b', null, usd(m.px))); ul.append(li); done = true; };
      m.levels.forEach((l) => { if (!done && l.side === 'below') here(); const li = el('li', l.side); li.append(el('span', null, l.name), el('b', null, usd(l.px)), el('em', null, SM.pct((l.px / m.px - 1) * 100) + '%')); ul.append(li); });
      if (!done) here();
      c.append(ul, el('div', 'pn-atr', 'Typical move: ' + usd(m.atr4h) + ' per 4h candle, ' + usd(m.atrD) + ' a day'));
      if (k === 'XYZ100') { const n = dash.data('nas_signal'); if (n.status === 'ok' && n.data[0]) { const x = n.data[0]; c.append(el('div', 'pn-atr', 'NQ Snapback (your own system, outside this plan): ' + x.status + '. RSI(2) ' + x.rsi2 + ' at the ' + SM.fmtDay(SM.parse(x.date)) + ' close; it buys under 10.')); } }
      box.append(c);
    });
  });

  dash.draw('pn-review', (tb) => {
    const d = dash.data('plan_review'); if (SM.fail(tb, d, 4, 'plan review')) return;
    const tone = {Retired: 'neg', Removed: 'neg', Stale: 'warn', 'Needs work': 'warn', 'Now live': 'pos', Updated: 'pos', Current: 'pos', Kept: 'pos', Replaced: 'pos'};
    tb.replaceChildren(); d.data.forEach((r) => { const tr = el('tr'); tr.className = 'rv'; tr.append(el('td', 'w', r.item)); const v = el('td', 'nw'); v.append(el('span', 'dk-pill ' + (tone[r.verdict] || ''), r.verdict)); const w = el('td', 'w', r.was), n = el('td', 'w', r.now); w.dataset.l = 'Was'; n.dataset.l = 'Now'; tr.append(v, w, n); tb.append(tr); });
  });
  // charts inside a folded group have no width until it opens
  document.querySelectorAll('details.rs').forEach((d) => d.addEventListener('toggle', () => { if (d.open) window.dispatchEvent(new Event('resize')); }));
  // a link to a section inside a folded group opens the group first
  const reveal = () => { const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); const g = t && t.closest('details.rs'); if (g && !g.open) { g.open = true; requestAnimationFrame(() => t.scrollIntoView()); } };
  window.addEventListener('hashchange', reveal); reveal();
})();
