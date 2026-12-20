const ucEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ucPct = (v) => (v == null ? '—' : SM.pct(v) + '%');
let ucMode = 'all', ucSel = null, moMode = 'all';
const ucToday = () => new Date().toISOString().slice(0, 10);
const ucTone = (up, n) => { if (!n) return 'cf'; const s = up / n; return s >= 0.75 ? 'su' : s >= 0.6 ? 'lu' : s <= 0.25 ? 'sd' : s <= 0.4 ? 'ld' : 'cf'; };
const ucF = (r, k) => r[(ucMode === 'bear' ? 'b_' : '') + k];

document.querySelectorAll('[data-ucmode]').forEach((b) => b.addEventListener('click', () => {
  ucMode = b.getAttribute('data-ucmode');
  document.querySelectorAll('[data-ucmode]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  dash.draw('uc-cal'); dash.draw('uc-det');
}));
document.querySelectorAll('[data-momode]').forEach((b) => b.addEventListener('click', () => {
  moMode = b.getAttribute('data-momode');
  document.querySelectorAll('[data-momode]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  dash.draw('mo-cards');
}));

dash.draw('uc-cal', (el) => {
  const d = dash.data('season_days'), ev = dash.data('events'); el.replaceChildren();
  if (!SM.ok(el, d, 'seasonal calendar')) return;
  el.replaceChildren();
  const evs = new Map((ev.status === 'ok' ? ev.data : []).map((e) => [e.date, e.event]));
  const t = ucToday();
  if (!ucSel) ucSel = d.data.some((r) => r.date === t) ? t : d.data[0].date;
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((n) => el.appendChild(ucEl('div', 'uc-hd', n)));
  const first = SM.parse(d.data[0].date); const lead = (first.getUTCDay() + 6) % 7;
  for (let i = 0; i < lead; i++) el.appendChild(ucEl('div', 'uc-cell uc-empty'));
  d.data.forEach((r) => {
    const dt = SM.parse(r.date), up = ucF(r, 'up'), n = ucF(r, 'years'), med = ucF(r, 'median');
    const b = ucEl('button', 'uc-cell uc-' + ucTone(up, n) + (r.date < t ? ' uc-past' : '') + (r.date === t ? ' uc-today' : '') + (r.date === ucSel ? ' uc-on' : ''));
    b.type = 'button';
    b.append(ucEl('div', 'uc-d', (dt.getUTCDate() === 1 || r.date === d.data[0].date ? SM.fmtDay(dt) : String(dt.getUTCDate())) + (evs.has(r.date) ? ' ★' : '')));
    const u = ucEl('div', 'uc-u', up + '/' + n + ' up'); u.setAttribute('data-source', 'season_days'); u.setAttribute('data-field', (ucMode === 'bear' ? 'b_' : '') + 'up'); u.setAttribute('data-where', 'date=' + r.date);
    b.append(u, ucEl('div', 'uc-m', ucPct(med)));
    b.addEventListener('click', () => { ucSel = r.date; dash.draw('uc-cal'); dash.draw('uc-det'); });
    el.appendChild(b);
  });
});

dash.draw('uc-det', (el) => {
  const d = dash.data('season_days'), ev = dash.data('events'), lp = dash.data('live_price'), l1 = dash.data('ltf_1d'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data) { el.textContent = '—'; return; }
  const r = d.data.find((x) => x.date === ucSel) || d.data[0]; const t = ucToday();
  const e = (ev.status === 'ok' ? ev.data : []).find((x) => x.date === r.date);
  const B = ucMode === 'bear';
  const head = ucEl('div', 'uc-dh');
  head.append(ucEl('span', 'uc-dt', SM.fmtDayW(SM.parse(r.date)) + (r.date === t ? ' · today' : '')), ucEl('span', 'uc-dc', ucF(r, 'up') + ' of ' + ucF(r, 'years') + (B ? ' bear seasons' : ' seasons') + ' closed up · median ' + ucPct(ucF(r, 'median')) + (e ? ' · ★ ' + e.event : '')));
  const g = ucEl('div', 'uc-dg');
  const box = (cls, lab, lines) => { const b = ucEl('div', 'uc-db ' + cls); b.appendChild(ucEl('div', 'uc-dl', lab)); lines.forEach((l) => b.appendChild(ucEl('div', null, l))); return b; };
  g.append(
    box('up', 'Up days', ['Closed ' + ucPct(ucF(r, 'up_close')) + ', best ' + ucPct(ucF(r, 'up_best')), 'Ran to ' + ucPct(ucF(r, 'up_high')) + ', max ' + ucPct(ucF(r, 'up_max_high'))]),
    box('dn', 'Down days', ['Closed ' + ucPct(ucF(r, 'dn_close')) + ', worst ' + ucPct(ucF(r, 'dn_worst')), 'Fell to ' + ucPct(ucF(r, 'dn_low')) + ', worst ' + ucPct(ucF(r, 'dn_worst_low'))]),
    box('rg', 'Typical day', ['Range ' + ucPct(ucF(r, 'med_range')) + ' (max ' + ucPct(ucF(r, 'max_range')) + ')', 'Low ' + ucPct(ucF(r, 'med_low')) + ' · high ' + ucPct(ucF(r, 'med_high'))]));
  if (r.date >= t && lp.status === 'ok' && lp.data.length) {
    let a = Number(lp.data[0].last), lab = 'from the live price';
    if (r.date === t && l1.status === 'ok' && l1.data) { const dayOf = (x) => { const s = String(x); if (/^\d{4}-/.test(s)) return s.slice(0, 10); const n = Number(s); const dd = new Date(n < 1e12 ? n * 1000 : n); return isNaN(dd.getTime()) ? '' : dd.toISOString().slice(0, 10); }; const c = l1.data.filter((x) => dayOf(x.time) < t); if (c.length) { a = Number(c[c.length - 1].close); lab = 'from yesterday’s close'; } }
    const at = (v) => (v == null ? '—' : SM.usd(Math.round(a * (1 + v / 100) / 100) * 100));
    g.append(box('px', 'In price, ' + lab, ['Typical ' + at(ucF(r, 'med_low')) + ' – ' + at(ucF(r, 'med_high')), 'Extreme ' + at(ucF(r, 'dn_worst_low')) + ' – ' + at(ucF(r, 'up_max_high'))]));
  }
  const yrs = ucEl('div', 'uc-yrs');
  r.detail.split(' ').forEach((s) => { const [yy, v] = s.split(':'); const bear = ['2014/15', '2018/19', '2019/20', '2022/23', '2025/26'].indexOf(yy) >= 0; if (B && !bear) return; const c = ucEl('span', 'uc-y ' + (Number(v) > 0 ? 'pos' : 'neg'), yy + ' ' + v + '%'); if (bear) c.classList.add('uc-yb'); yrs.appendChild(c); });
  el.append(head, g, yrs);
});

dash.draw('mo-cards', (el) => {
  const d = dash.data('month_stats'); el.replaceChildren();
  if (!SM.ok(el, d, 'monthly stats')) return;
  el.replaceChildren();
  const B = moMode === 'bear'; const nowM = new Date().getUTCMonth() + 1;
  const WK = ['days 1–7', 'days 8–14', 'days 15–21', 'days 22–end'];
  d.data.forEach((r) => {
    const f = (k) => r[(B ? 'b_' : '') + k];
    const c = ucEl('div', 'mo-card' + (r.m === nowM ? ' mo-now' : ''));
    const h = ucEl('div', 'mo-head'); h.append(ucEl('span', 'mo-name', r.month + (r.m === nowM ? ' · now' : '')));
    const chip = ucEl('span', 'sr-chip ' + (f('up') / f('years') >= 0.6 ? 'up' : f('up') / f('years') <= 0.4 ? 'dn' : 'mx'), 'Up ' + f('up') + '/' + f('years'));
    chip.setAttribute('data-source', 'month_stats'); chip.setAttribute('data-field', (B ? 'b_' : '') + 'up'); chip.setAttribute('data-where', 'month=' + r.month);
    h.appendChild(chip); c.appendChild(h);
    const nums = ucEl('div', 'mo-nums');
    const av = ucEl('div', 'mo-big ' + SM.cls(f('avg'))); av.append(ucEl('b', null, ucPct(f('avg'))), ucEl('i', null, 'average'));
    av.setAttribute('data-source', 'month_stats'); av.setAttribute('data-field', (B ? 'b_' : '') + 'avg'); av.setAttribute('data-where', 'month=' + r.month);
    const me = ucEl('div', 'mo-big ' + SM.cls(f('median'))); me.append(ucEl('b', null, ucPct(f('median'))), ucEl('i', null, 'median'));
    nums.append(av, me); c.appendChild(nums);
    const lo = f('worst'), hi = f('best');
    if (lo != null && hi != null) {
      const rg = ucEl('div', 'mo-range');
      const span = hi - lo || 1; const pos = (v) => ((v - lo) / span) * 100;
      const bar = ucEl('div', 'mo-bar'); const z = ucEl('span', 'mo-zero'); if (lo < 0 && hi > 0) { z.style.left = pos(0) + '%'; bar.appendChild(z); }
      const m = ucEl('span', 'mo-med'); m.style.left = pos(f('median')) + '%'; bar.appendChild(m);
      rg.append(bar);
      const labs = ucEl('div', 'mo-rl'); labs.append(ucEl('span', 'neg', 'Worst ' + ucPct(lo) + (B ? '' : ' (' + r.worst_year + ')')), ucEl('span', 'pos', 'Best ' + ucPct(hi) + (B ? '' : ' (' + r.best_year + ')')));
      rg.appendChild(labs); c.appendChild(rg);
    }
    const by = ucEl('div', 'mo-bears'); by.appendChild(ucEl('span', 'mo-lab', 'Bear years'));
    (r.bear_detail || '').split(' ').filter(Boolean).forEach((s) => { const [yy, v] = s.split(':'); by.appendChild(ucEl('span', 'uc-y ' + (Number(v) > 0 ? 'pos' : 'neg'), yy + ' ' + (Number(v) > 0 ? '+' : '') + Number(v).toFixed(1) + '%')); });
    if (!r.bear_detail) by.appendChild(ucEl('span', 'mo-muted', 'none finished yet'));
    c.appendChild(by);
    const tm = ucEl('div', 'mo-timing');
    const line = (lab, key, cls) => {
      const bk = String(f(key) || '0,0,0,0').split(',').map(Number); const n = bk.reduce((a, b) => a + b, 0);
      const row = ucEl('div', 'mo-tl'); row.appendChild(ucEl('span', 'mo-lab', lab));
      const bars = ucEl('div', 'mo-wk'); const mxv = Math.max(...bk, 1); const top = bk.indexOf(Math.max(...bk));
      bk.forEach((v, i) => { const s = ucEl('span', cls + (i === top && v > 0 ? ' top' : '')); s.style.height = (4 + (v / mxv) * 18) + 'px'; s.title = WK[i] + ': ' + v + ' of ' + n; bars.appendChild(s); });
      row.append(bars, ucEl('span', 'mo-wt', n ? WK[top] + ' · ' + bk[top] + ' of ' + n : 'no data'));
      return row;
    };
    tm.append(line('High', 'hi_buckets', 'hi'), line('Low', 'lo_buckets', 'lo'));
    c.appendChild(tm);
    el.appendChild(c);
  });
});
