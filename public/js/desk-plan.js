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
      if (t.evidence) { const v = el('div', 'pn-ev' + (/^Unproven/.test(t.evidence.grade) ? ' weak' : '')); v.append(el('b', null, 'Track record: ' + t.evidence.grade.toLowerCase()), el('span', null, t.evidence.text)); d.before(v); }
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
      if (m.realized) { const g = (m.px / m.realized - 1) * 100, r = el('div', 'pn-real ' + (g >= 0 ? 'up' : 'dn')); r.append(el('b', null, 'Realized price ' + usd(m.realized)), el('span', null, 'The average on-chain cost of all coins. Price is ' + Math.abs(g).toFixed(1) + '% ' + (g >= 0 ? 'above' : 'below') + ' it. Below it, the average holder is at a loss, which is where past bear markets bottomed over months, not days.')); ul.before(r); }
      box.append(c);
    });
  });

  // tested signals outside the plan
  dash.draw('sg-cards', (box) => {
    const N = dash.data('nas_signal'), K = dash.data('daily3'), P = dash.data('plan_now'), A = dash.data('hl_account');
    if (N.status !== 'ok') { box.textContent = 'Loading…'; return; }
    const eqr = A.status === 'ok' ? A.data.find((r) => r.kind === 'equity') : null, eq = eqr ? eqr.value : 0, openIds = new Set(Array.from(box.querySelectorAll('details[open]')).map((d) => d.dataset.id)), out = [];
    const card = (id, name, st, cls, meta, need, vals, ev, weak, rules) => {
      const c = el('article', 'pn-t long ' + cls), h = el('div', 'pn-th'); h.append(el('h3', null, name), el('span', 'pn-st ' + cls, st)); c.append(h, el('div', 'pn-tm', meta), el('p', 'pn-need', need));
      const g = el('div', 'pn-lv'); vals.forEach(([k, v, x]) => { const b = el('div'); b.append(el('div', 'pn-k', k), el('div', 'pn-v ' + (x || ''), v)); g.append(b); }); c.append(g);
      const v = el('div', 'pn-ev' + (weak ? ' weak' : '')); v.append(el('b', null, ev[0]), el('span', null, ev[1])); c.append(v);
      const d = el('details', 'pn-d'); d.dataset.id = id; d.open = openIds.has(id); d.append(el('summary', null, 'Rules')); rules.forEach((x) => d.append(el('p', null, x))); c.append(d); out.push(c);
    };
    const q = N.data[0], xy = P.status === 'ok' && P.data ? P.data.market.XYZ100.px : null, e = q.in_trade ? q.entry : q.trigger_close, u = eq && e ? eq * 0.01 / (0.12 * e) : null, f3 = d3.format('.3f');
    card('snap', 'NQ Snapback', q.in_trade ? (q.new ? 'Buy signal' : 'In a trade') : 'Waiting', q.in_trade ? 'go' : 'wait', 'Long XYZ100 · your own system · last Nasdaq close ' + SM.fmtDay(SM.parse(q.date)),
      q.in_trade ? 'Exit on a Nasdaq close above ' + usd(q.exit_close) + ', or after 10 sessions (day ' + q.days + ' now)' : 'A Nasdaq close under ' + usd(q.trigger_close) + ' at the next session would trigger it' + (xy ? ', ' + Math.abs((q.trigger_close / xy - 1) * 100).toFixed(1) + '% ' + (q.trigger_close < xy ? 'below' : 'above') + ' the price now' : ''),
      [['RSI(2)', String(q.rsi2)], [q.in_trade ? 'Entry' : 'Entry if triggered', usd(e)], ['Stop (12%)', usd(e * 0.88), 'neg'], ['Size at 1% risk', u ? f3(u) + ' units' : '—']],
      ['Track record: held up out of sample', '509 trades since 1986, after costs: average +0.76%, 69% won. On 2010–2026, after the rules were set: 194 trades, +0.61%. The worst trade lost 23.6%, in the early years.'], false,
      ['Buy when RSI(2) on Nasdaq-100 closes is under 10. Double size when it is under 5 and the index is below its 200-day average.', 'Sell on a close above the 5-day average, or after 10 sessions. The stop is 12% under the entry.', 'With a stop that wide, 1% risk is a small position, so a typical win adds well under 0.1% to the account. It counts as a second Nasdaq trade if the January long is open.']);
    if (K.status === 'ok' && K.data) {
      const R = K.data.map((r) => ({coin: r.coin, x: SignalEngine.breakout(r.k, Date.now(), r.k[r.k.length - 1].c)})).filter((r) => r.x), done = R.reduce((a, r) => a.concat(r.x.paper), []), act = R.filter((r) => r.x.state !== 'wait'), sig = R.some((r) => r.x.state === 'signal');
      const avg = done.length ? done.reduce((a, t) => a + t.r, 0) / done.length : null, dt = (t) => new Date(t).toLocaleDateString('en-US', {timeZone: 'UTC', month: 'short', day: 'numeric'});
      card('brk', '20-day breakout', sig ? 'New paper signal' : act.length ? 'Paper trade open' : 'Waiting', sig ? 'warn' : 'later', 'Long BTC, ETH, SOL · paper only, don\'t trade it yet · daily close at 6 pm CT',
        R.map((r) => r.coin + (r.x.state === 'wait' ? ': needs a daily close above ' + usd(r.x.trigger) + ' (' + r.x.away.toFixed(1) + '% away)' : ': long from ' + usd(r.x.entry) + ' on ' + dt(r.x.since) + ', exit on a daily close under ' + usd(r.x.exit))).join('. ') + '.',
        R.map((r) => [r.coin + ' stop' + (r.x.state === 'wait' ? ' if triggered' : ''), usd(r.x.stop), 'neg']).concat([['Paper score', done.length + ' of 20' + (avg == null ? '' : ', ' + (avg >= 0 ? '+' : '−') + Math.abs(avg).toFixed(2) + 'R avg')]]),
        ['Track record: passed, but lumpy', '134 trades since 2016, after costs and funding: average +11.7%, but only 43% won. Most of the profit came from 2017, 2020 and 2023. It lost a little in 2025 and 2026.'], true,
        ['Buy a daily close above the highest high of the previous 20 days. Stop two daily ATRs under the entry.', 'Sell on a daily close under the lowest low of the previous 10 days.', 'Paper trades count from Dec 28, 2026. After 20 finished ones it gets a review before any real money.']);
    }
    box.replaceChildren(...out);
  });

  dash.draw('pn-review', (tb) => {
    const d = dash.data('plan_review'); if (SM.fail(tb, d, 4, 'plan review')) return;
    const tone = {Retired: 'neg', Removed: 'neg', Stale: 'warn', 'Needs work': 'warn', 'Now live': 'pos', Updated: 'pos', 'Not supported': 'warn', Current: 'pos', Kept: 'pos', Replaced: 'pos'};
    tb.replaceChildren(); d.data.forEach((r) => { const tr = el('tr'); tr.className = 'rv'; tr.append(el('td', 'w', r.item)); const v = el('td', 'nw'); v.append(el('span', 'dk-pill ' + (tone[r.verdict] || ''), r.verdict)); const w = el('td', 'w', r.was), n = el('td', 'w', r.now); w.dataset.l = 'Was'; n.dataset.l = 'Now'; tr.append(v, w, n); tb.append(tr); });
  });
  // charts inside a folded group have no width until it opens
  document.querySelectorAll('details.rs').forEach((d) => d.addEventListener('toggle', () => { if (d.open) window.dispatchEvent(new Event('resize')); }));
  // a link to a section inside a folded group opens the group first
  const reveal = () => { const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); const g = t && t.closest('details.rs'); if (g && !g.open) { g.open = true; requestAnimationFrame(() => t.scrollIntoView()); } };
  // links to a section that moved to the research page still work
  const moved = () => { if (document.body.dataset.page === 'main' && location.hash.length > 1 && !document.getElementById(location.hash.slice(1))) location.replace('research.html' + location.hash); };
  window.addEventListener('hashchange', () => { moved(); reveal(); }); moved(); reveal();
})();

// Season against reality: how the calendar has done this season, and the tests on "is the high already in"
dash.draw('st-box', (box) => {
  const D = dash.data('season_track'), S = dash.data('season_tests');
  if (D.status !== 'ok' || S.status !== 'ok' || !D.data || !S.data) { box.textContent = 'Loading…'; return; }
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const t = S.data[0], pc = (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%'), tone = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '');
  box.replaceChildren();
  const g = el('div', 'st-g');
  [['BTC', t.btc_since, t.btc_usual, t.btc_hit, t.btc_n, t.asof_btc], ['Nasdaq', t.nas_since, t.nas_usual, t.nas_hit, t.nas_n, t.asof_nas]].forEach(([m, now, usual, h, n, d]) => {
    const c = el('div', 'st-c'); c.append(el('div', 'st-m', m + ' since Nov 27'), el('div', 'st-v ' + tone(now), pc(now)));
    c.append(el('div', 'st-s', (usual == null ? '' : 'Usual by now: ' + pc(usual) + '. ') + 'Calendar called ' + h + ' of ' + n + ' leaning days right (to ' + SM.fmtDay(SM.parse(d)) + ').')); g.append(c);
  });
  box.append(g);
  const w = el('div', 'dk-tw'), tb = el('table', 'dk-table uc-tb'), th = el('thead'), hr = el('tr'), bd = el('tbody');
  ['Day', 'BTC lean', 'BTC did', 'Nasdaq lean', 'Nasdaq did'].forEach((x) => hr.append(el('th', null, x))); th.append(hr);
  const days = Array.from(new Set(D.data.map((r) => r.date))).sort().slice(-8).reverse(), L = {1: 'Up', 0: 'None', '-1': 'Down'};
  days.forEach((k) => { const tr = el('tr'); tr.append(el('td', null, SM.fmtDayW(SM.parse(k))));
    ['BTC', 'Nasdaq'].forEach((m) => { const r = D.data.find((x) => x.date === k && x.market === m); tr.append(el('td', null, r ? L[r.lean] : 'closed'), el('td', r ? tone(r.actual) : '', r ? pc(r.actual) + (r.hit == null ? '' : r.hit ? ' ✓' : ' ✗') : '—')); }); bd.append(tr); });
  tb.append(th, bd); w.append(tb); box.append(w);
  const v = el('div', 'uc-verdict'); v.append(el('h4', null, 'Is the January high already in?')); const ul = el('ul');
  ['BTC: a coin flip. It traded above its Dec 17–24 high by Jan 7 in ' + t.btc_newhigh7 + ' of ' + t.btc_years + ' years, and by Jan 31 in ' + t.btc_newhigh31 + '.',
    'Nasdaq: probably not. It went above its December high by Jan 29 in ' + t.nas_newhigh + ' of ' + t.nas_years + ' years, and in ' + t.nas_newhigh_b + ' of ' + t.nas_years_b + ' that started below the 200-day average, like this one.',
    (t.nas_run == null ? '' : 'But Nasdaq ran ' + pc(t.nas_run) + ' off its low before Christmas. ') + 'After early runs of 4% or more, Dec 28 – Jan 29 was up in only ' + t.nas_early_up + ' of ' + t.nas_early_n + ' years (median ' + pc(t.nas_early_med) + '), against ' + t.nas_calm_up + ' of ' + t.nas_calm_n + ' (' + pc(t.nas_calm_med) + ') without one. In below-average years it was still ' + t.nas_early_b_up + ' of ' + t.nas_early_b_n + ', which is too few to trust.',
    'Options expiry: weak before, not after. BTC fell in the two days before ' + t.dec_before_dn + ' of ' + t.dec_n + ' December expiries, and in the two days after only ' + t.dec_after_dn + '.'].forEach((x) => ul.append(el('li', null, x)));
  v.append(ul); box.append(v);
});
