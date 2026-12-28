const ucEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ucPct = (v) => (v == null ? '—' : SM.pct(v) + '%');
let ucMk = 'BTC', ucMode = '', ucSel = null, moMode = 'all';
const UC_BTC_BEAR = ['2014/15', '2018/19', '2019/20', '2022/23', '2025/26'];
const ucFacts = () => { const f = dash.data('nas_facts'); return f.status === 'ok' && f.data ? f.data[0] : null; };
const ucModes = () => (ucMk === 'BTC' ? [['', 'All 12 seasons'], ['b_', 'Bear seasons (5)']] : [['', 'All 41 seasons'], ['r_', 'Last 20'], ['b_', 'Below 200-day avg (11), like now'], ['m_', 'Midterm years (10)']]);
const ucDays = () => dash.data(ucMk === 'BTC' ? 'season_days' : 'nas_days');
const ucDrawAll = () => ['uc-intro', 'uc-modes', 'uc-cal', 'uc-det', 'uc-leg', 'uc-nas', 'uc-foot'].forEach((k) => dash.draw(k));
document.querySelectorAll('[data-ucmk]').forEach((b) => b.addEventListener('click', () => {
  ucMk = b.getAttribute('data-ucmk'); ucMode = '';
  document.querySelectorAll('[data-ucmk]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  ucDrawAll();
}));
// BTC days are UTC days (they start 6 pm Central); Nasdaq dates follow the Central calendar
const ucToday = () => new Date(Date.now() - (ucMk === 'NAS' ? 6 * 3600000 : 0)).toISOString().slice(0, 10);
// Nasdaq closes up on about 55% of all days, so its colors are measured from there; BTC keeps its old bands
const ucTone = (up, n) => { if (!n) return 'cf'; const s = up / n, c = ucMk === 'BTC' ? [0.75, 0.6, 0.4, 0.25] : [0.7, 0.62, 0.48, 0.4]; return s >= c[0] ? 'su' : s >= c[1] ? 'lu' : s <= c[3] ? 'sd' : s <= c[2] ? 'ld' : 'cf'; };
const ucF = (r, k) => r[ucMode + k];

dash.draw('uc-intro', (el) => { el.replaceChildren(ucEl('p', 'dk-note', ucMk === 'BTC'
  ? 'Each day shows how many past seasons closed up and the median move. Switch to bear seasons for the closest match to now. Tap a day for its ranges, today\'s price band and every year. ★ = scheduled event; faded days have passed.'
  : 'Each day shows how many past years closed up on that date and the median move. Tap a day for its ranges, the same trading day counted from the start or end of the month, and every year. ★ = scheduled event; gray days are closed.')); });
dash.draw('uc-modes', (el) => {
  el.replaceChildren();
  ucModes().forEach(([k, lab]) => { const b = ucEl('button', k === ucMode ? 'on' : '', lab); b.type = 'button'; b.setAttribute('aria-pressed', k === ucMode ? 'true' : 'false'); b.addEventListener('click', () => { ucMode = k; ['uc-modes', 'uc-cal', 'uc-det', 'uc-nas'].forEach((x) => dash.draw(x)); }); el.appendChild(b); });
});
dash.draw('uc-leg', (el) => {
  el.replaceChildren();
  (ucMk === 'BTC' ? [['su', '75%+ of years up'], ['lu', '60–74%'], ['cf', 'coin flip'], ['ld', '26–40%'], ['sd', '25% or less']] : [['su', '70%+ of years up'], ['lu', '62–69%'], ['cf', 'normal (about 55%)'], ['ld', '41–48%'], ['sd', '40% or less']])
    .forEach(([c, t]) => { const x = ucEl('span'); x.append(ucEl('i', 'c2-sw c2-' + c), document.createTextNode(t)); el.appendChild(x); });
  el.appendChild(ucEl('span', null, '★ event'));
});
dash.draw('uc-foot', (el) => {
  const f = ucFacts();
  el.textContent = ucMk === 'BTC' ? 'Bitstamp BTC/USD daily candles, 2014/15 to 2025/26, UTC days (each starts 6 pm Central the evening before). Bear seasons: ' + UC_BTC_BEAR.join(', ') + ', when BTC sat under its 200-day average in late November. No single day passes a significance test: read clusters, not single cells.'
    : f ? 'Nasdaq-100 index daily highs, lows and closes from Yahoo, ' + f.first.slice(0, 4) + ' to now, ' + d3.format(',')(f.sessions) + ' sessions. Moves are from the previous close, and XYZ100 follows the index but also trades nights and weekends. Below the 200-day average is measured on Nov 27: ' + f.bear_seasons.split(' ').join(', ') + '. Midterm: ' + f.mid_seasons.split(' ').join(', ') + '. Past patterns can fail. Not financial advice.' : '';
});

document.querySelectorAll('[data-momode]').forEach((b) => b.addEventListener('click', () => {
  moMode = b.getAttribute('data-momode');
  document.querySelectorAll('[data-momode]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  dash.draw('mo-cards');
}));

dash.draw('uc-cal', (el) => {
  const d = ucDays(), ev = dash.data('events'); el.replaceChildren();
  if (!SM.ok(el, d, 'seasonal calendar')) return;
  el.replaceChildren();
  const evs = new Map((ev.status === 'ok' ? ev.data : []).map((e) => [e.date, e.event]));
  const t = ucToday();
  if (!ucSel) ucSel = d.data.some((r) => r.date === t) ? t : d.data[0].date;
  if (ucMk === 'NAS' && !(d.data.find((r) => r.date === ucSel) || {}).open) ucSel = (d.data.find((r) => r.open && r.date >= ucSel) || d.data.find((r) => r.open)).date;
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((n) => el.appendChild(ucEl('div', 'uc-hd', n)));
  const first = SM.parse(d.data[0].date); const lead = (first.getUTCDay() + 6) % 7;
  for (let i = 0; i < lead; i++) el.appendChild(ucEl('div', 'uc-cell uc-empty'));
  d.data.forEach((r) => {
    if (r.open === false) { const c = ucEl('div', 'uc-cell uc-shut' + (r.date < t ? ' uc-past' : '')); const dd = SM.parse(r.date); c.append(ucEl('div', 'uc-d', dd.getUTCDate() === 1 || r.date === d.data[0].date ? SM.fmtDay(dd) : String(dd.getUTCDate()))); if (r.closed !== 'Weekend') c.append(ucEl('div', 'uc-m', 'closed')); el.appendChild(c); return; }
    const dt = SM.parse(r.date), up = ucF(r, 'up'), n = ucF(r, 'years'), med = ucF(r, 'median');
    const b = ucEl('button', 'uc-cell uc-' + ucTone(up, n) + (r.date < t ? ' uc-past' : '') + (r.date === t ? ' uc-today' : '') + (r.date === ucSel ? ' uc-on' : ''));
    b.type = 'button';
    b.append(ucEl('div', 'uc-d', (dt.getUTCDate() === 1 || r.date === d.data[0].date ? SM.fmtDay(dt) : String(dt.getUTCDate())) + (evs.has(r.date) ? ' ★' : '')));
    const u = ucEl('div', 'uc-u', up + '/' + n + (ucMk === 'BTC' ? ' up' : '')); u.setAttribute('data-source', ucMk === 'BTC' ? 'season_days' : 'nas_days'); u.setAttribute('data-field', ucMode + 'up'); u.setAttribute('data-where', 'date=' + r.date);
    b.append(u, ucEl('div', 'uc-m', ucPct(med)));
    b.addEventListener('click', () => { ucSel = r.date; dash.draw('uc-cal'); dash.draw('uc-det'); });
    el.appendChild(b);
  });
});

dash.draw('uc-det', (el) => {
  const nas = ucMk === 'NAS', d = ucDays(), ev = dash.data('events'), lp = dash.data('live_price'), l1 = dash.data('ltf_1d'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data) { el.textContent = '—'; return; }
  const r = d.data.find((x) => x.date === ucSel) || d.data[0]; const t = ucToday();
  const e = (ev.status === 'ok' ? ev.data : []).find((x) => x.date === r.date);
  const B = ucMode === 'b_', setName = nas ? {'': ' years', r_: ' of the last 20 years it traded', b_: ' years below the 200-day average', m_: ' midterm years'}[ucMode] : B ? ' bear seasons' : ' seasons';
  if (r.open === false) { el.textContent = '—'; return; }
  const head = ucEl('div', 'uc-dh');
  head.append(ucEl('span', 'uc-dt', SM.fmtDayW(SM.parse(r.date)) + (r.date === t ? ' · today' : '')), ucEl('span', 'uc-dc', ucF(r, 'up') + ' of ' + ucF(r, 'years') + setName.replace(' of the last 20 years it traded', ' years since 2006') + ' closed up · median ' + ucPct(ucF(r, 'median')) + (e ? ' · ★ ' + e.event : '')));
  const g = ucEl('div', 'uc-dg');
  const box = (cls, lab, lines) => { const b = ucEl('div', 'uc-db ' + cls); b.appendChild(ucEl('div', 'uc-dl', lab)); lines.forEach((l) => b.appendChild(ucEl('div', null, l))); return b; };
  g.append(
    box('up', 'Up days', ['Closed ' + ucPct(ucF(r, 'up_close')) + ', best ' + ucPct(ucF(r, 'up_best')), 'Ran to ' + ucPct(ucF(r, 'up_high')) + ', max ' + ucPct(ucF(r, 'up_max_high'))]),
    box('dn', 'Down days', ['Closed ' + ucPct(ucF(r, 'dn_close')) + ', worst ' + ucPct(ucF(r, 'dn_worst')), 'Fell to ' + ucPct(ucF(r, 'dn_low')) + ', worst ' + ucPct(ucF(r, 'dn_worst_low'))]),
    box('rg', 'Typical day', ['Range ' + ucPct(ucF(r, 'med_range')) + ' (max ' + ucPct(ucF(r, 'max_range')) + ')', 'Low ' + ucPct(ucF(r, 'med_low')) + ' · high ' + ucPct(ucF(r, 'med_high'))]));
  if (nas) {
    const s = (k) => r[ucMode + 's_' + k];
    g.append(box('sl', r.slot[0].toUpperCase() + r.slot.slice(1), ['Up ' + s('up') + ' of ' + s('years') + ', median ' + ucPct(s('median')), 'Uses every year, no weekend gaps']));
    g.append(box('sl', 'Does it hold up?', [r.grade, 'Average before 2006 ' + ucPct(r.h1) + ', since ' + ucPct(r.h2)]));
    const mk = dash.data('market'), sig = dash.data('nas_signal'), h = mk.status === 'ok' && mk.data ? mk.data[0].XYZ100 : null, pc = r.date === t && sig.status === 'ok' && sig.data && sig.data[0].date < t ? Number(sig.data[0].close) : null;
    if ((pc || h) && r.date >= t) { const at = (v) => SM.usd(Math.round((pc || h.px) * (1 + v / 100) / 10) * 10); g.append(box('px', pc ? 'In price, from the last index close' : 'In XYZ100, from the live price', ['Typical ' + at(ucF(r, 'med_low')) + ' – ' + at(ucF(r, 'med_high')), 'Extreme ' + at(ucF(r, 'dn_worst_low')) + ' – ' + at(ucF(r, 'up_max_high'))])); }
  }
  if (!nas && r.date >= t && lp.status === 'ok' && lp.data.length) {
    let a = Number(lp.data[0].last), lab = 'from the live price';
    if (r.date === t && l1.status === 'ok' && l1.data) { const dayOf = (x) => { const s = String(x); if (/^\d{4}-/.test(s)) return s.slice(0, 10); const n = Number(s); const dd = new Date(n < 1e12 ? n * 1000 : n); return isNaN(dd.getTime()) ? '' : dd.toISOString().slice(0, 10); }; const c = l1.data.filter((x) => dayOf(x.time) < t); if (c.length) { a = Number(c[c.length - 1].close); lab = 'from yesterday’s close'; } }
    const at = (v) => (v == null ? '—' : SM.usd(Math.round(a * (1 + v / 100) / 100) * 100));
    g.append(box('px', 'In price, ' + lab, ['Typical ' + at(ucF(r, 'med_low')) + ' – ' + at(ucF(r, 'med_high')), 'Extreme ' + at(ucF(r, 'dn_worst_low')) + ' – ' + at(ucF(r, 'up_max_high'))]));
  }
  const yrs = ucEl('div', 'uc-yrs'), bears = nas ? r.bear.split(' ') : UC_BTC_BEAR, mids = nas ? r.mid.split(' ') : [];
  r.detail.split(' ').forEach((s) => { const [yy, v] = s.split(':'); const bear = bears.indexOf(yy) >= 0; if ((B && !bear) || (ucMode === 'm_' && mids.indexOf(yy) < 0) || (ucMode === 'r_' && yy < '2006')) return; const c = ucEl('span', 'uc-y ' + (Number(v) > 0 ? 'pos' : 'neg'), (nas ? yy.slice(2) : yy) + ' ' + v + '%'); if (bear) c.classList.add('uc-yb'); yrs.appendChild(c); });
  el.append(head, g, yrs);
});

// Nasdaq only: what survived testing, date windows, January conditions, the trade itself, months
dash.draw('uc-nas', (el) => {
  const open = new Set(Array.from(el.querySelectorAll('details[open]')).map((x) => x.dataset.k)); el.replaceChildren();
  if (ucMk !== 'NAS') return;
  const f = ucFacts(), W = dash.data('nas_windows'), I = dash.data('nas_if'), T = dash.data('nas_trade'), M = dash.data('nas_months');
  if (!f || [W, I, T, M].some((x) => x.status !== 'ok' || !x.data)) { el.textContent = 'Loading…'; return; }
  const P = ucMode, name = (ucModes().find((m) => m[0] === P) || ['', ''])[1].replace(/, like now| \(\d+\)/g, '');
  const table = (heads, rows) => { const w = ucEl('div', 'dk-tw'), t = ucEl('table', 'dk-table uc-tb'), h = ucEl('tr'), th = ucEl('thead'), tb = ucEl('tbody'); heads.forEach((x) => h.appendChild(ucEl('th', null, x))); th.appendChild(h);
    rows.forEach((r) => { const tr = ucEl('tr', r.hi ? 'uc-hi' : ''); r.c.forEach((c) => { const v = Array.isArray(c) ? c : [c]; tr.appendChild(ucEl('td', v[1] || '', v[0])); }); tb.appendChild(tr); }); t.append(th, tb); w.appendChild(t); return w; };
  const sg = (v) => [ucPct(v), v > 0 ? 'pos' : v < 0 ? 'neg' : ''];
  const sec = (k, title, sub, ...kids) => { const d = ucEl('details', 'uc-sec'); d.dataset.k = k; d.open = open.has(k); const s = ucEl('summary'); s.append(ucEl('b', null, title), ucEl('span', null, sub)); d.append(s, ...kids); return d; };
  const our = T.data.find((r) => /our rule/.test(r.entry) && r.stop === 'wide' && r.set === 'Below 200-day');
  const v = ucEl('div', 'uc-verdict'); v.appendChild(ucEl('h3', null, 'What survived testing'));
  const ul = ucEl('ul'); [
    'Single days: no proven edge. ' + f.special_date + ' of ' + f.days + ' dates looked special, and luck alone gives about ' + d3.format('.0f')(f.luck_date) + '. Dates that were strong before 2006 were no stronger after.',
    'The January long: only stands out when Nasdaq starts below its 200-day average, like this year. Dec 28 – Jan 29 rose in ' + f.b_up + ' of ' + f.b_years + ' such years, average ' + ucPct(f.b_avg) + '. The same hold at any other time below that average made ' + ucPct(f.ctl_avg) + '.',
    'In all other years it was ordinary: up ' + f.above_up + ' of ' + f.above_years + ', average ' + ucPct(f.above_avg) + '.',
    'That is 11 years of evidence, so it is a lean, not a certainty. Keep plan size.'].forEach((x) => ul.appendChild(ucEl('li', null, x)));
  v.appendChild(ul); el.appendChild(v);
  el.appendChild(sec('win', 'Date windows', name + ': up years, average, usual dip and how it compares with normal',
    table(['Window', 'Up', 'Median', 'Average', 'Usual dip', 'Worst dip', 'Before 2006', 'Since', 'Against normal (all years)'], W.data.map((r) => ({hi: /our trade/.test(r.window), c: [r.window, r[P + 'up'] + '/' + r[P + 'years'], sg(r[P + 'median']), sg(r[P + 'avg']), ucPct(r[P + 'dip']), ucPct(r[P + 'worst_dip']), sg(r.early), sg(r.late), r.verdict]}))),
    ucEl('p', 'dk-sub', 'Normal means 2,000 random windows of the same length in the same years. None of the 15 windows passes once you account for testing 15 of them.')));
  el.appendChild(sec('trade', 'The January long, tested', name + ': entries and stops compared, held to Jan 29, after 0.1% costs',
    table(['Entry', 'Stop', 'Won', 'Stopped', 'Median', 'Average', 'Worst'], T.data.filter((r) => r.set === {'': 'All', r_: 'Last 20', b_: 'Below 200-day', m_: 'Midterm'}[P]).map((r) => ({hi: /our rule/.test(r.entry) && r.stop === 'wide', c: [r.entry, {plan: 'Plan rule (about ' + d3.format('.1f')(r.stop_dist) + '%)', wide: '7.5%, like this year', none: 'None'}[r.stop], r.won + '/' + r.years, String(r.stopped), sg(r.median), sg(r.avg), sg(r.worst)]}))),
    ucEl('p', 'dk-sub', 'Funding is not included. The plan stop sits under the 10-session low. In most years that was about 3% away and got hit often. This year it is wider, so the 7.5% rows are the closest match.')));
  el.appendChild(sec('if', 'If this, then January', 'How January went after different starts',
    table(['If', 'Then', 'Up', 'Median', 'Average', 'Worst'], I.data.map((r) => ({hi: /\(now\)/.test(r.case), c: [r.case.replace(' (now)', ', like now'), r.covers, r.up + '/' + r.years, sg(r.median), sg(r.avg), sg(r.worst)]})))));
  const mp = P === 'b_' ? '' : P === 'm_' ? 'b_' : P;
  el.appendChild(sec('mon', 'All twelve months', (P === 'b_' ? 'All 41 seasons' : name) + ': monthly returns since 1985',
    table(['Month', 'Up', 'Median', 'Average', 'Best', 'Worst'], M.data.map((r) => ({hi: r.m === new Date().getUTCMonth() + 1, c: [r.month, r[mp + 'up'] + '/' + r[mp + 'years'], sg(r[mp + 'median']), sg(r[mp + 'avg']), sg(r[mp + 'best']), sg(r[mp + 'worst'])]})))));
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
