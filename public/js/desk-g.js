const wkRange = () => { const t0 = Date.now() - 6 * 3600000; const iso = (t) => new Date(t).toISOString().slice(0, 10); return [iso(t0), iso(t0 + 6 * 864e5)]; };
dash.calc('week_score', { inputs: ['confluence_days'], title: 'This week\'s seasonal tally', description: 'Seasonal points summed over today and the next six days (Central time), with the count of lean-up and lean-down days.', fn: (confluence_days) => { const [WK0, WK1] = wkRange(); const ds = confluence_days.filter((r) => r.date >= WK0 && r.date <= WK1); return [{week: WK0 + ' to ' + WK1, points: ds.reduce((s, r) => s + Number(r.season_points), 0), up_days: ds.filter((r) => Number(r.season_points) > 0).length, down_days: ds.filter((r) => Number(r.season_points) < 0).length}]; } });
const wkS = () => { const d = dash.data('week_score'); return d.status === 'ok' && d.data && d.data.length ? d.data[0] : null; };
dash.draw('wk-points', (el) => { const r = wkS(); el.textContent = r ? (r.points > 0 ? '+' : '') + r.points : '—'; el.className = r ? (r.points > 0 ? 'pos' : r.points < 0 ? 'neg' : 'neu') : ''; });
dash.draw('wk-word', (el) => { const r = wkS(); el.textContent = r ? (r.points >= 3 ? 'a lean-up week' : r.points <= -3 ? 'a lean-down week' : 'no edge from the calendar alone') : '—'; });
dash.draw('wk-up', (el) => { const r = wkS(); el.textContent = r ? String(r.up_days) : '—'; });
dash.draw('wk-down', (el) => { const r = wkS(); el.textContent = r ? String(r.down_days) : '—'; });
dash.draw('wk-days', (el) => {
  const P = dash.data('week_ahead'), C = dash.data('confluence_days');
  if (!SM.ok(el, P, 'week plan') || !SM.ok(el, C, 'daily confluence')) return;
  el.replaceChildren();
  const cm = new Map(C.data.map((r) => [r.date, r]));
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const today = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
  const left = P.data.filter((p) => p.date >= today);
  if (!left.length) { el.textContent = 'This plan has run out: its last day was ' + (P.data.length ? SM.fmtDayW(SM.parse(P.data[P.data.length - 1].date)) : 'not set') + '. Ask Claude for a new one.'; return; }
  left.forEach((p) => {
    const c = cm.get(p.date) || {}; const v = Number(c.season_points || 0);
    const card = mk('div', 'wk-day ' + (v > 0 ? 'wk-up' : v < 0 ? 'wk-dn' : 'wk-mx'));
    const head = mk('div', 'wk-head');
    head.append(mk('div', 'wk-date', SM.fmtDayW(SM.parse(p.date))));
    const pill = mk('span', 'dk-pill ' + (v > 0 ? 'pos' : v < 0 ? 'neg' : 'neu'), (c.bias || '—') + ' ');
    const pts = mk('span', null, (v > 0 ? '+' : '') + v);
    pts.setAttribute('data-source', 'confluence_days'); pts.setAttribute('data-field', 'season_points'); pts.setAttribute('data-where', 'date=' + p.date);
    pill.appendChild(pts); head.appendChild(pill); card.appendChild(head);
    if (p.event_ct) { const ev = mk('div', 'wk-ev', p.event_ct); ev.setAttribute('data-source', 'week_ahead'); ev.setAttribute('data-field', 'event_ct'); ev.setAttribute('data-where', 'date=' + p.date); card.appendChild(ev); }
    if (c.reasons) card.appendChild(mk('div', 'wk-why', 'Seasonal: ' + c.reasons));
    if (c.low_reasons) card.appendChild(mk('div', 'wk-why', 'Low timing: ' + c.low_reasons));
    const ta = mk('div', 'wk-ta'); ta.append(mk('span', 'wk-lab', 'Chart '), document.createTextNode(p.ta_focus)); ta.setAttribute('data-source', 'week_ahead'); ta.setAttribute('data-field', 'ta_focus'); ta.setAttribute('data-where', 'date=' + p.date); card.appendChild(ta);
    const ac = mk('div', 'wk-act'); ac.append(mk('span', 'wk-lab', 'Do '), document.createTextNode(p.action)); ac.setAttribute('data-source', 'week_ahead'); ac.setAttribute('data-field', 'action'); ac.setAttribute('data-where', 'date=' + p.date); card.appendChild(ac);
    el.appendChild(card);
  });
});
dash.draw('wk-trades', (tb) => {
  const d = dash.data('week_trades'); if (SM.fail(tb, d, 10, 'trade ideas')) return;
  tb.replaceChildren();
  d.data.forEach((r) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', r.id);
    const td = (txt, cls) => { const c = document.createElement('td'); c.textContent = txt; if (cls) c.className = cls; tr.appendChild(c); return c; };
    td(r.id, 'nw');
    const sc = td('', 'nw'); const sp = document.createElement('span'); sp.className = 'dk-pill ' + (r.side === 'Long' ? 'pos' : r.side === 'Short' ? 'neg' : 'neu'); sp.textContent = r.side; sc.appendChild(sp);
    const st = td('', 'w'); const b = document.createElement('b'); b.textContent = r.setup; st.append(b, document.createElement('br'), document.createTextNode(r.trigger)); if (r.note) { const nt = document.createElement('div'); nt.className = 'wk-why'; nt.textContent = r.note; st.appendChild(nt); }
    td(SM.usd(r.entry), 'n'); td(SM.usd(r.stop), 'n neg'); td(SM.usd(r.t1) + ' / ' + SM.usd(r.t2), 'n pos');
    td(r.rr_t1 + 'R / ' + r.rr_t2 + 'R', 'n');
    const risk = Number((dash.params() || {}).risk) || r.risk_usd;   // live 1% of equity, or the figure typed in the auto plan
    td(Number((risk / Math.abs(r.entry - r.stop)).toFixed(3)) + ' ' + (r.unit || 'BTC') + ' · $' + risk, 'n');
    td(r.best_days, 'w');
    const L = dash.data('trade_live'); const lv = L.status === 'ok' && L.data ? L.data.find((x) => x.id === r.id) : null;
    const stc = td('', 'w'); const s2 = document.createElement('span'); s2.className = 'dk-pill ' + (lv ? (lv.tone === 'live' ? 'pos' : lv.tone === 'off' ? 'neg' : 'neu') : 'neu'); s2.style.whiteSpace = 'normal'; s2.textContent = lv ? lv.state : r.status; stc.append(s2, document.createElement('br'), document.createTextNode('Invalid: ' + r.kill));
    tb.appendChild(tr);
  });
});
