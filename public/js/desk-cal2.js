window.SM2 = { mk: 'BTC', sel: null };
const C2 = { el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }, cls: {'Strong up': 'su', 'Lean up': 'lu', 'Coin flip': 'cf', 'Lean down': 'ld', 'Strong down': 'sd'}, mark(e, field, key) { e.setAttribute('data-source', 'seasonal_v2'); e.setAttribute('data-field', field); e.setAttribute('data-where', 'key=' + encodeURIComponent(key)); return e; } };
dash.draw('cal2', (el) => {
  const d = dash.data('seasonal_v2');
  if (!SM.ok(el, d, 'corrected calendar')) return;
  el.replaceChildren();
  const rows = d.data.filter((r) => r.market === SM2.mk);
  const m = new Map(rows.map((r) => [r.date, r]));
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((h) => el.appendChild(C2.el('div', 'c2-hd', h)));
  const ks = rows.map((r) => r.date).sort(); const k0 = ks[0], k1 = ks[ks.length - 1];
  const f = SM.parse(k0); let t = f.getTime() - ((f.getUTCDay() + 6) % 7) * 864e5; const end = SM.parse(k1).getTime();
  while (t <= end) {
    const dt = new Date(t), k = dt.toISOString().slice(0, 10), r = m.get(k), inr = k >= k0 && k <= k1;
    if (!r || !inr) { el.appendChild(C2.el('div', 'c2-cell c2-empty' + (inr ? ' c2-closed' : ''), inr ? String(dt.getUTCDate()) : '')); }
    else {
      const c = C2.el('button', 'c2-cell c2-' + (C2.cls[r.lean] || 'cf') + (SM2.sel === k ? ' c2-sel' : '')); c.type = 'button';
      const agree = r.lean !== 'Coin flip' && Math.sign(r.regime_median) === Math.sign(r.all_median) && Math.abs(r.regime_median) > 0.15;
      c.setAttribute('aria-label', SM.fmtDayW(dt) + ': ' + r.lean + ', up ' + r.all_up + ' of ' + r.all_n + ' years');
      c.appendChild(C2.el('div', 'c2-d', dt.getUTCDate() + (agree ? ' ●' : '') + (r.event ? ' ★' : '')));
      c.appendChild(C2.mark(C2.el('div', 'c2-u', r.all_up + '/' + r.all_n), 'all_up', r.key));
      c.addEventListener('click', () => { SM2.sel = k; dash.draw('cal2'); dash.draw('cal2-det'); });
      el.appendChild(c);
    }
    t += 864e5;
  }
});
dash.draw('cal2-det', (el) => {
  const d = dash.data('seasonal_v2'); el.replaceChildren();
  const r = d.status === 'ok' && SM2.sel ? d.data.find((x) => x.market === SM2.mk && x.date === SM2.sel) : null;
  if (!r) { el.textContent = 'Tap a day for its numbers.'; return; }
  const set = SM2.mk === 'BTC' ? 'Years below the 200-day average' : 'Drawdown years';
  el.append(C2.el('b', null, SM.fmtDayW(SM.parse(r.date)) + ' · ' + r.lean), document.createElement('br'), document.createTextNode('All years: median '));
  el.append(C2.mark(C2.el('span', null, SM.pct2(r.all_median) + '%'), 'all_median', r.key), document.createTextNode(', up ' + r.all_up + ' of ' + r.all_n + '. ' + set + ': median '));
  el.append(C2.mark(C2.el('span', null, SM.pct2(r.regime_median) + '%'), 'regime_median', r.key), document.createTextNode(', up ' + r.regime_up + ' of ' + r.regime_n + '.' + (r.event ? ' Event: ' + r.event + '.' : '')));
});
document.querySelectorAll('.c2-tg button').forEach((b) => b.addEventListener('click', () => {
  SM2.mk = b.getAttribute('data-mk'); SM2.sel = null;
  document.querySelectorAll('.c2-tg button').forEach((o) => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  document.querySelectorAll('[data-c2note]').forEach((p) => { p.hidden = p.getAttribute('data-c2note') !== SM2.mk; });
  dash.draw('cal2'); dash.draw('cal2-det');
}));
