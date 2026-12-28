// desk-live.js: the live pages (nasdaq.html, btc.html) and the setups list on the main page.
// Prices stream over Hyperliquid's websocket. Every setup, level and score is worked out in the browser from that price; nothing here is typed in or stored.
dash.calc('nas_now', { inputs: ['nas_daily', 'market', 'm15', 'nas_vix'], fn: (daily, market, m15, vix) => NasEngine.run({daily: daily, m15: m15[0].XYZ100, h1: market[0].XYZ100.h1, px: market[0].XYZ100.px, vix: vix[0] ? vix[0].close : null, vixDate: vix[0] ? vix[0].date : null, now: Date.now()}) });
(function () {
  const H = 3600e3, D = 864e5, MK = document.body.dataset.mkt || '', NAS = MK === 'XYZ100';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const usd = (v) => (v == null ? '—' : '$' + d3.format(',.0f')(v)), sg = (v, n) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(n == null ? 2 : n) + '%';
  const ct = (t, o) => new Date(t).toLocaleString('en-US', Object.assign({timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit'}, o || {}));
  const mkt = () => { const d = dash.data('market'); return d.status === 'ok' ? d.data[0][MK] : null; };
  const plan = () => { const d = dash.data('plan_now'); return d.status === 'ok' ? d.data : null; };
  const nas = () => { const d = dash.data('nas_now'); return d.status === 'ok' ? d.data : null; };
  const eq = () => { const d = dash.data('hl_account'), r = d.status === 'ok' ? d.data.find((x) => x.kind === 'equity') : null; return r ? r.value : 0; };
  const waiting = (box, id) => { const d = dash.data(id); if (!box.children.length || d.status === 'error') box.textContent = d.status === 'error' ? 'Couldn\'t load this from Hyperliquid. Trying again.' : 'Loading live data…'; };
  const opened = (box) => new Set(Array.from(box.querySelectorAll('details[open]')).map((d) => d.dataset.id));

  // ---------- price, on every tick ----------
  let lastPx = null;
  function tick() {
    const m = Live.px[MK], p = document.getElementById('lv-px'); if (!m || !p) return;
    p.textContent = usd(m); if (lastPx && m !== lastPx) { p.classList.remove('up', 'dn'); void p.offsetWidth; p.classList.add(m > lastPx ? 'up' : 'dn'); } lastPx = m;
    const k = mkt(), c = document.getElementById('lv-chg'); if (k && k.open24) { const g = (m / k.open24 - 1) * 100; c.textContent = sg(g) + ' in 24h'; c.className = g >= 0 ? 'pos' : 'neg'; }
    const f = Live.ctx[MK]; if (f) document.getElementById('lv-fund').textContent = 'Funding ' + sg(f.funding * 24 * 365 * 100, 1) + ' a year, ' + (f.funding >= 0 ? 'longs pay' : 'shorts pay');
  }
  function beat() {
    const e = document.getElementById('lv-beat'); if (!e) return; const s = Live.at ? Math.round((Date.now() - Live.at) / 1000) : null, bad = s == null || s > 45;
    e.className = 'lv-beat ' + (bad ? 'bad' : 'ok'); e.textContent = s == null ? 'Connecting…' : bad ? 'Feed lost, last price ' + s + 's ago' : (Live.mode === 'stream' ? 'Live, streaming' : 'Live, every 5s') + (s > 4 ? ' · ' + s + 's ago' : '');
    const q = document.getElementById('lv-sess'); if (q && NAS) { const n = nas(); if (n) { const x = n.session, t = (x.open_now ? x.closes : x.opens) - Date.now(), hh = Math.floor(t / H), mm = Math.floor(t % H / 60e3); if (t > 0) q.textContent = (x.open_now ? 'US session open, closes in ' : 'US session closed, opens in ') + (hh ? hh + 'h ' : '') + mm + 'm'; } }
  }
  if (MK) { Live.on(tick); setInterval(beat, 1000); beat(); }

  // ---------- what now ----------
  dash.draw('lv-call', (box) => {
    const p = plan(); if (!p) { waiting(box, 'plan_now'); return; }
    const T = p.trades.filter((t) => t.market === MK), bad = p.guard.filter((g) => !g.ok), go = T.find((t) => t.state === 'go'), pos = T.find((t) => t.state === 'open'), n = NAS ? nas() : null, s = n ? n.setups : [], fire = s.filter((x) => x.state === 'signal'), near = s.filter((x) => x.would && x.state === 'wait');
    let tone = 'flat', a, b;
    if (bad.length) { tone = 'bad'; a = 'Stand down: ' + bad.map((g) => g.label.toLowerCase() + ' ' + g.value).join('; '); b = bad.map((g) => g.note).filter(Boolean).join('. '); }
    else if (go) { tone = 'go'; a = 'Enter now: ' + go.name; b = go.side + ' ' + go.setup.size.toFixed(3) + ' at about ' + usd(go.setup.entry) + ', stop ' + usd(go.setup.stop); }
    else if (pos) { tone = 'go'; a = 'Holding: ' + pos.name; b = pos.exit_now || pos.exit; }
    else if (fire.length) { tone = 'go'; a = 'Setup triggered: ' + fire.map((x) => x.name).join(', '); b = 'Outside the plan. Take one Nasdaq position at most.'; }
    else if (near.length) { tone = 'warn'; a = 'Getting close: ' + near.map((x) => x.name).join(', '); b = 'Would trigger if the session closed at this price. Wait for the 3 pm CT close.'; }
    else { const w = T.find((t) => t.state === 'wait'); a = 'No trade right now'; b = w ? 'Next: ' + w.name + '. ' + w.need : 'Nothing in the plan for this market is open.'; }
    box.className = 'pn-call ' + tone; box.replaceChildren(el('b', null, a), el('span', null, b));
  });

  // ---------- position ----------
  dash.draw('lv-pos', (box) => {
    const d = dash.data('hl_account'); if (d.status !== 'ok') { waiting(box, 'hl_account'); return; }
    const q = d.data.find((r) => r.kind === 'position' && r.coin.replace('xyz:', '') === MK); box.replaceChildren();
    if (!q) { box.append(el('p', 'dk-note', 'No open position in this market.')); return; }
    const px = Live.px[MK] || Math.abs(q.value / q.size), pl = (px - q.entry) * q.size, g = el('div', 'pn-lv'), put = (k, v, c) => { const x = el('div'); x.append(el('div', 'pn-k', k), el('div', 'pn-v ' + (c || ''), v)); g.append(x); };
    put(q.size > 0 ? 'Long' : 'Short', Math.abs(q.size) + ''); put('Entry', usd(q.entry)); put('Open P&L', (pl >= 0 ? '+$' : '−$') + d3.format(',.0f')(Math.abs(pl)), pl >= 0 ? 'pos' : 'neg'); put('Stop', q.has_stop ? usd(q.stop_px) : 'NO STOP', q.has_stop ? '' : 'neg'); put('Leverage', (Math.abs(q.size) * px / eq()).toFixed(1) + 'x'); put('Liquidation', q.liq ? usd(q.liq) : '—'); box.append(g);
  });

  // ---------- setups ----------
  const ST = {signal: ['Triggered', 'go'], in: ['Running', 'later'], wait: ['Waiting', 'wait']};
  function setupCard(s, open, E) {
    const st = s.would && s.state === 'wait' ? ['Close to triggering', 'warn'] : ST[s.state], c = el('article', 'pn-t long ' + st[1]), h = el('div', 'pn-th'); h.append(el('h3', null, s.name), el('span', 'pn-st ' + st[1], st[0])); c.append(h, el('p', 'pn-need', s.need));
    const g = el('div', 'pn-lv'), put = (k, v, x) => { const b = el('div'); b.append(el('div', 'pn-k', k), el('div', 'pn-v ' + (x || ''), v)); g.append(b); }, size = E && s.entry > s.stop ? E * s.risk / 100 / (s.entry - s.stop) : null;
    if (s.state === 'in') { put('Entry', usd(s.entry)); put('Now', sg(s.open_pct), s.open_pct >= 0 ? 'pos' : 'neg'); put('Stop', usd(s.stop), 'neg'); put('Since', SM.fmtDay(SM.parse(s.since))); }
    else { put(s.state === 'signal' ? 'Entry' : s.trigger && !s.would ? 'Entry if triggered' : 'Entry at this price', usd(s.entry)); put('Stop', usd(s.stop) + ' (' + ((1 - s.stop / s.entry) * 100).toFixed(1) + '%)', 'neg'); put('Size', size ? size.toFixed(3) + ' units' : '—'); put('Risk', E ? usd(E * s.risk / 100) + ' (' + s.risk + '%)' : '—'); }
    c.append(g); if (s.state === 'in') c.append(el('div', 'pn-proj', 'The system is in this trade. If you didn\'t take the signal, don\'t chase it.'));
    const v = el('div', 'pn-ev'); v.append(el('b', null, s.grade), el('span', null, s.ev)); c.append(v);
    const d = el('details', 'pn-d'); d.dataset.id = s.id; d.open = open.has(s.id); d.append(el('summary', null, 'Rules and last trades'), el('p', null, s.rule)); const ul = el('ul'); s.recent.forEach((t) => ul.append(el('li', t.ret >= 0 ? 'ok' : 'no', SM.fmtDay(SM.parse(t.in)) + ' to ' + SM.fmtDay(SM.parse(t.out)) + ': ' + sg(t.ret) + ' (' + t.why + ')'))); d.append(ul); c.append(d); return c;
  }
  const order = (a) => a.slice().sort((x, y) => rank(x) - rank(y)), rank = (s) => (s.state === 'signal' ? 0 : s.would && s.state === 'wait' ? 1 : s.state === 'wait' ? 2 : 3);
  dash.draw('lv-setups', (box) => { const n = nas(); if (!n) { waiting(box, 'nas_now'); return; } const o = opened(box), E = eq(); box.replaceChildren(...order(n.setups).map((s) => setupCard(s, o, E))); });
  // short list for the main page
  dash.draw('lv-list', (box) => {
    const n = nas(); if (!n) { waiting(box, 'nas_now'); return; }
    box.replaceChildren(...order(n.setups).map((s) => { const st = s.would && s.state === 'wait' ? ['Close', 'warn'] : ST[s.state], a = el('a', 'lv-row'); a.href = 'nasdaq.html#setups'; const t = el('div'); t.append(el('b', null, s.name), el('span', null, s.need)); a.append(t, el('em', 'pn-st ' + st[1], st[0])); return a; }));
  });

  // ---------- plan trades for this market ----------
  dash.draw('lv-plan', (box) => {
    const p = plan(); if (!p) { waiting(box, 'plan_now'); return; }
    const T = p.trades.filter((t) => t.market === MK && t.state !== 'done'); box.replaceChildren(); if (!T.length) box.append(el('p', 'dk-note', 'No plan trade in this market.'));
    T.forEach((t) => { const L = {go: ['Enter now', 'go'], open: ['Open', 'go'], blocked: ['Blocked', 'warn'], wait: ['Waiting', 'wait'], later: ['Not open yet', 'later'], missed: ['Missed', 'later'], off: ['Off', 'later']}[t.state], s = t.setup, c = el('article', 'pn-t long ' + L[1]), h = el('div', 'pn-th'), g = el('div', 'pn-lv'), put = (k, v, x) => { const b = el('div'); b.append(el('div', 'pn-k', k), el('div', 'pn-v ' + (x || ''), v)); g.append(b); }; h.append(el('h3', null, t.name), el('span', 'pn-st ' + L[1], L[0])); put('Entry at this price', usd(s.entry)); put('Stop', usd(s.stop) + ' (' + s.stopPct.toFixed(1) + '%)', 'neg'); put('Size', s.size.toFixed(3) + ' ' + t.unit); put('Risk', usd(s.risk) + ' (' + t.risk_pct + '%)');
      const ul = el('ul', 'lv-chk'); t.checks.forEach((k) => ul.append(el('li', k[0] ? 'ok' : 'no', (k[0] ? '✓ ' : '○ ') + k[1]))); c.append(h, el('p', 'pn-need', t.need), ul, g); if (t.evidence) { const v = el('div', 'pn-ev' + (/^Unproven/.test(t.evidence.grade) ? ' weak' : '')); v.append(el('b', null, 'Track record: ' + t.evidence.grade.toLowerCase()), el('span', null, t.evidence.text)); c.append(v); } box.append(c); });
  });
  dash.draw('lv-brk', (box) => {
    const K = dash.data('daily3'); if (K.status !== 'ok') { waiting(box, 'daily3'); return; } const r = K.data.find((x) => x.coin === 'BTC'), px = Live.px.BTC || r.k[r.k.length - 1].c, x = SignalEngine.breakout(r.k, Date.now(), px); box.replaceChildren(); if (!x) return;
    const c = el('article', 'pn-t long later'), h = el('div', 'pn-th'); h.append(el('h3', null, '20-day breakout'), el('span', 'pn-st later', x.state === 'wait' ? 'Paper, waiting' : 'Paper, running')); c.append(h, el('p', 'pn-need', x.state === 'wait' ? 'Needs a daily close (6 pm CT) above ' + usd(x.trigger) + ', ' + x.away.toFixed(1) + '% away' : 'Long from ' + usd(x.entry) + ', now ' + x.open_r.toFixed(1) + 'R. Exit on a daily close under ' + usd(x.exit)));
    const v = el('div', 'pn-ev weak'); v.append(el('b', null, 'Track it, don\'t trade it yet'), el('span', null, 'Passed the long test, but lost a little in 2025 and 2026. It gets a review after 20 paper trades.')); c.append(v); box.append(c);
  });

  // ---------- chart ----------
  let TF = '1h'; const wrapVw = (k, from) => { let a = 0, b = 0; return k.map((x) => { if (x.t < from) return null; a += (x.h + x.l + x.c) / 3 * x.v; b += x.v; return b ? a / b : null; }); };
  const wk0 = () => { const d = Math.floor(Date.now() / D) * D; return d - ((new Date(d).getUTCDay() + 6) % 7) * D; };
  function bars() { const m = mkt(), d = dash.data('m15'); return !m ? null : TF === '15m' ? (d.status === 'ok' ? d.data[0][MK] : null) : TF === '1h' ? m.h1 : TF === '4h' ? m.h4 : m.d1; }
  dash.draw('lv-chart', (box) => {
    const all = bars(), m = mkt(), p = plan(); if (!all || !m) { waiting(box, 'market'); return; }
    const W = Math.max(320, box.clientWidth || 360), Ht = W < 600 ? 300 : 380, R = 58, n = Math.min(all.length, W < 600 ? 60 : 130), k = all.slice(-n), vw = TF === '1D' ? null : wrapVw(all, wk0()).slice(-n);
    const x = d3.scaleBand().domain(d3.range(n)).range([4, W - R]).padding(0.28), lo = d3.min(k, (d) => d.l), hi = d3.max(k, (d) => d.h), pad = (hi - lo) * 0.06, y = d3.scaleLinear().domain([lo - pad, hi + pad]).range([Ht - 24, 8]);
    box.replaceChildren(); const s = SM.svg(box, W, Ht, MK + ' ' + TF + ' candles, price now ' + usd(m.px)); s.append('g').selectAll('line').data(y.ticks(5)).join('line').attr('x1', 0).attr('x2', W - R).attr('y1', y).attr('y2', y).attr('stroke', 'rgba(255,255,255,.07)');
    s.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', W - R + 6).attr('y', (d) => y(d) + 4).attr('fill', '#8b96a5').attr('font-size', 11).text(d3.format(',.0f'));
    const col = (d) => (d.c >= d.o ? '#34d399' : '#ff6b6b'); s.append('g').selectAll('line').data(k).join('line').attr('x1', (d, i) => x(i) + x.bandwidth() / 2).attr('x2', (d, i) => x(i) + x.bandwidth() / 2).attr('y1', (d) => y(d.h)).attr('y2', (d) => y(d.l)).attr('stroke', col);
    s.append('g').selectAll('rect').data(k).join('rect').attr('x', (d, i) => x(i)).attr('width', x.bandwidth()).attr('y', (d) => y(Math.max(d.o, d.c))).attr('height', (d) => Math.max(1, Math.abs(y(d.o) - y(d.c)))).attr('fill', col);
    if (vw) s.append('path').datum(vw).attr('fill', 'none').attr('stroke', '#f0c04f').attr('stroke-width', 1.6).attr('d', d3.line().defined((d) => d != null).x((d, i) => x(i) + x.bandwidth() / 2).y(y));
    const line = (v, c, t, dash_) => { if (v == null || v < y.domain()[0] || v > y.domain()[1]) return; s.append('line').attr('x1', 0).attr('x2', W - R).attr('y1', y(v)).attr('y2', y(v)).attr('stroke', c).attr('stroke-dasharray', dash_ || '5 4'); s.append('text').attr('x', 6).attr('y', y(v) - 4).attr('fill', c).attr('font-size', 11).text(t); };
    const L = p ? p.market[MK] : null; if (L) { line(L.vwapM, '#b79cf0', 'monthly VWAP'); line(L.hi7, '#8b96a5', '7-day high'); line(L.lo7, '#8b96a5', '7-day low'); }
    const A = dash.data('hl_account'), q = A.status === 'ok' ? A.data.find((r) => r.kind === 'position' && r.coin.replace('xyz:', '') === MK) : null; if (q) { line(q.entry, '#6aa8ff', 'your entry', '2 3'); line(q.stop_px, '#ff6b6b', 'your stop', '2 3'); }
    s.append('line').attr('x1', 0).attr('x2', W - R).attr('y1', y(m.px)).attr('y2', y(m.px)).attr('stroke', '#6aa8ff').attr('stroke-width', 1); s.append('rect').attr('x', W - R + 1).attr('y', y(m.px) - 10).attr('width', R - 2).attr('height', 20).attr('rx', 5).attr('fill', '#6aa8ff'); s.append('text').attr('x', W - R / 2).attr('y', y(m.px) + 4).attr('text-anchor', 'middle').attr('fill', '#08111f').attr('font-size', 12).attr('font-weight', 700).text(d3.format(',.0f')(m.px));
    [0, Math.floor(n / 2), n - 1].forEach((i, j) => s.append('text').attr('x', x(i) + (j === 2 ? x.bandwidth() : 0)).attr('y', Ht - 6).attr('text-anchor', ['start', 'middle', 'end'][j]).attr('fill', '#8b96a5').attr('font-size', 11).text(ct(k[i].t, TF === '1D' ? {hour: undefined, minute: undefined, month: 'short', day: 'numeric', timeZone: 'UTC'} : {month: 'short', day: 'numeric'})));
  });
  document.querySelectorAll('[data-tf]').forEach((b) => b.addEventListener('click', () => { TF = b.dataset.tf; document.querySelectorAll('[data-tf]').forEach((z) => { z.classList.toggle('on', z === b); z.setAttribute('aria-pressed', String(z === b)); }); dash.draw('lv-chart'); }));

  // ---------- levels ----------
  function levels() {
    const m = mkt(), p = plan(); if (!m || !p) return null; const L = p.market[MK], n = NAS ? nas() : null, o = [], add = (t, v) => { if (v != null && isFinite(v)) o.push({n: [t], v: v}); };
    L.levels.forEach((l) => add(l.name, l.px)); const w = wk0(), wb = m.h1.filter((c) => c.t >= w), pw = m.h1.filter((c) => c.t >= w - 7 * D && c.t < w); if (wb.length) add('week open', wb[0].o); if (pw.length > 100) { let a = 0, b = 0; pw.forEach((c) => { a += (c.h + c.l + c.c) / 3 * c.v; b += c.v; }); add('last week\'s VWAP', a / b); }
    if (n) { add('last cash close', n.last.c); add('last session high', n.last.h); add('last session low', n.last.l); add('50-day average', n.avgs.s50); add('200-day average', n.avgs.s200); if (n.live) { add('today\'s cash open', n.live.o); add('today\'s session high', n.live.h); add('today\'s session low', n.live.l); } }
    else { const K = dash.data('daily3'); if (K.status === 'ok') { const c = K.data.find((r) => r.coin === 'BTC').k.map((z) => z.c), av = (q) => (c.length >= q ? c.slice(-q).reduce((a, z) => a + z, 0) / q : null); add('50-day average', av(50)); add('200-day average', av(200)); } const y = m.d1[m.d1.length - 2]; if (y) { add('yesterday\'s high', y.h); add('yesterday\'s low', y.l); add('yesterday\'s close', y.c); } }
    const st = NAS ? 500 : 1000; add('round number', Math.ceil(m.px / st) * st); add('round number', Math.floor(m.px / st) * st);
    o.sort((a, b) => b.v - a.v); const out = []; o.forEach((l) => { const z = out[out.length - 1]; if (z && Math.abs(z.v / l.v - 1) < 0.0006) { l.n.forEach((t) => { if (z.n.indexOf(t) < 0) z.n.push(t); }); } else out.push(l); });
    return {px: m.px, up: out.filter((l) => l.v > m.px).slice(-7), dn: out.filter((l) => l.v <= m.px).slice(0, 7), atr: L.atr4h};
  }
  dash.draw('lv-levels', (box) => {
    const z = levels(); if (!z) { waiting(box, 'market'); return; } const ul = el('ul', 'pn-l'), row = (l, c) => { const li = el('li', c); li.append(el('span', null, l.n.join(' + ')), el('b', null, usd(l.v)), el('em', null, sg((l.v / z.px - 1) * 100))); if (l.n.length > 1) li.classList.add('strong'); ul.append(li); };
    z.up.forEach((l) => row(l, 'above')); const h = el('li', 'here'); h.append(el('span', null, 'Price now'), el('b', null, usd(z.px))); ul.append(h); z.dn.forEach((l) => row(l, 'below')); box.replaceChildren(ul, el('div', 'pn-atr', 'A normal 4h candle moves ' + usd(z.atr) + '. Bold rows have two or more levels in the same place.'));
  });

  // ---------- timeframes ----------
  const ema = (c, n) => { const a = 2 / (n + 1); let e = c[0]; c.forEach((x) => { e = x * a + e * (1 - a); }); return e; };
  function rsi(c) { let u = 0, d = 0; for (let i = 1; i < c.length; i++) { const x = c[i] - c[i - 1], a = Math.max(x, 0), b = Math.max(-x, 0); if (i <= 14) { u += a / 14; d += b / 14; } else { u = (u * 13 + a) / 14; d = (d * 13 + b) / 14; } } return d ? 100 - 100 / (1 + u / d) : 100; }
  dash.draw('lv-tf', (tb) => {
    const m = mkt(), q = dash.data('m15'); tb.replaceChildren(); if (!m || q.status !== 'ok') return;
    [['15m', q.data[0][MK]], ['1h', m.h1], ['4h', m.h4], ['Daily', m.d1]].forEach(([n, k]) => { const c = k.map((x) => x.c), v = c[c.length - 1], a = ema(c, 20), b = ema(c, 50), t = v > a && a > b ? 'Up' : v < a && a < b ? 'Down' : 'Mixed', r = rsi(c); let ho = (k[0].o + k[0].c) / 2, hc = 0; k.forEach((x, i) => { const p = hc; hc = (x.o + x.h + x.l + x.c) / 4; if (i) ho = (ho + p) / 2; }); const g = hc > ho && v > ema(c, 5), d = hc < ho && v < ema(c, 5);
      const tr = el('tr'); [[n], [t, t === 'Up' ? 'pos' : t === 'Down' ? 'neg' : ''], [r.toFixed(0) + (r > 70 ? ' hot' : r < 30 ? ' washed out' : '')], [g ? 'Up' : d ? 'Down' : 'Mixed', g ? 'pos' : d ? 'neg' : '']].forEach((z) => tr.append(el('td', z[1], z[0]))); tb.append(tr); });
  });

  // ---------- Nasdaq scorecard ----------
  const gauge = (box, v, word) => { const c = v > 10 ? 'pos' : v < -10 ? 'neg' : '', t = el('div', 'lv-g'); t.append(el('b', c, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v)), el('span', null, word)); const b = el('div', 'pn-bar lv-bar'), i = el('i'); i.style.left = (v + 100) / 2 + '%'; b.append(i); box.replaceChildren(t, b); };
  dash.draw('lv-trend', (box) => { const n = nas(); if (!n) { waiting(box, 'nas_now'); return; } const v = n.tech.trend; gauge(box, v, v <= -50 ? 'High risk of a 5% drop' : v < -10 ? 'Raised risk of a 5% drop' : v <= 10 ? 'Mixed' : 'Lower risk of a 5% drop'); });
  dash.draw('lv-bounce', (box) => { const n = nas(); if (!n) { waiting(box, 'nas_now'); return; } const v = n.tech.bounce; gauge(box, v, v >= 30 ? 'Oversold, bounce odds are high' : v > 0 ? 'Leaning oversold' : v === 0 ? 'No bounce edge' : 'Stretched, a poor spot for new longs'); });
  dash.draw('lv-score', (tb) => { const n = nas(); tb.replaceChildren(); if (!n) return; [['Trend and risk', n.tech.trendRows], ['Bounce', n.tech.bounceRows]].forEach(([g, R]) => { const h = el('tr'), t = el('td', 'lv-gh', g); t.colSpan = 3; h.append(t); tb.append(h); R.forEach((r) => { const tr = el('tr'); tr.append(el('td', 'w', r[0]), el('td', null, r[3]), el('td', r[1] > 0 ? 'pos' : r[1] < 0 ? 'neg' : '', r[1] > 0 ? 'Bullish' : r[1] < 0 ? 'Bearish' : 'Neutral')); tb.append(tr); }); }); });
  dash.draw('lv-asof', (e) => { const n = nas(); if (!n) return; e.textContent = 'Finished sessions to ' + SM.fmtDay(SM.parse(n.last.d)) + (n.last.perp ? ' (last one from XYZ100 prices)' : '') + ', plus the live price' + (n.gap ? '. Missing: ' + n.gap : '') + '.'; });
})();
