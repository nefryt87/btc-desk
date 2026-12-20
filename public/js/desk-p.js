dash.calc('swing_live', {
  inputs: ['day_swings', 'live_price', 'ltf_1d'],
  title: 'Historical day ranges in today\'s prices',
  description: 'Each upcoming day\'s historical moves, turned into price levels: today\'s from yesterday\'s close, later days from that same last daily close, so the levels reset once a day at the UTC close. Typical band = the median low and median high of all years; extreme band = the worst low on down days and the best high on up days.',
  fn: (day_swings, live_price, ltf_1d) => {
    const today = new Date().toISOString().slice(0, 10);
    const p = live_price.length ? Number(live_price[0].last) : null;
    const dayOf = (t) => { const s = String(t); if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10); const n = Number(s); const d = new Date(isNaN(n) ? s : (n < 1e12 ? n * 1000 : n)); return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); };
    const closed = ltf_1d.filter((r) => dayOf(r.time) < today);
    const prevClose = closed.length ? Number(closed[closed.length - 1].close) : p;
    const closeDay = closed.length ? dayOf(closed[closed.length - 1].time) : null;
    const r100 = (v) => (v == null ? null : Math.round(v / 100) * 100);
    return day_swings.filter((r) => r.date >= today).map((r) => {
      const a = prevClose;
      const at = (pct) => (a == null || pct == null ? null : r100(a * (1 + pct / 100)));
      return Object.assign({}, r, {anchor: a == null ? null : Math.round(a), anchor_kind: closed.length ? 'daily close' : 'live price', anchor_date: closeDay,
        typ_low: at(r.median_low), typ_high: at(r.median_high), ext_low: at(r.dn_worst_low), ext_high: at(r.up_max_high)});
    });
  }
});

const swEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const swPct = (v) => (v == null ? '—' : SM.pct(v) + '%');
const swUsd = (v) => (v == null ? '—' : SM.usd(v));
const swTone = (r) => (r.up_years >= 9 ? 'su' : r.up_years === 8 ? 'lu' : r.up_years <= 3 ? 'sd' : r.up_years === 4 ? 'ld' : 'cf');
let swSel = null;

dash.draw('sw-cal', (el) => {
  const d = dash.data('swing_live'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = d.status === 'error' ? 'The day ranges could not be built.' : '—'; return; }
  if (!swSel || !d.data.find((r) => r.date === swSel)) swSel = d.data[0].date;
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((n) => el.appendChild(swEl('div', 'sw-hd', n)));
  const first = SM.parse(d.data[0].date); const lead = (first.getUTCDay() + 6) % 7;
  for (let i = 0; i < lead; i++) el.appendChild(swEl('div', 'sw-cell sw-empty'));
  d.data.forEach((r, i) => {
    const dt = SM.parse(r.date);
    const b = swEl('button', 'sw-cell sw-' + swTone(r) + (r.date === swSel ? ' sw-on' : '') + (i === 0 ? ' sw-today' : ''));
    b.type = 'button';
    b.append(swEl('div', 'sw-d', dt.getUTCDate() === 1 || i === 0 ? SM.fmtDay(dt) : String(dt.getUTCDate())));
    const u = swEl('div', 'sw-u', r.up_years + '↑ ' + r.down_years + '↓'); u.setAttribute('data-source', 'swing_live'); u.setAttribute('data-field', 'up_years'); u.setAttribute('data-where', 'date=' + r.date);
    b.append(u, swEl('div', 'sw-r', '±' + (r.median_range == null ? '' : (r.median_range / 2).toFixed(1)) + '%'));
    b.addEventListener('click', () => { swSel = r.date; dash.draw('sw-cal'); dash.draw('sw-det'); });
    el.appendChild(b);
  });
});

dash.draw('sw-det', (el) => {
  const d = dash.data('swing_live'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = '—'; return; }
  const r = d.data.find((x) => x.date === swSel) || d.data[0];
  const h = swEl('div', 'sw-dh'); h.append(swEl('span', 'sw-dt', SM.fmtDayW(SM.parse(r.date))), swEl('span', 'sw-dc', r.up_years + ' of ' + r.years + ' years closed up · bear seasons ' + r.bear_up + ' of ' + r.bear_years));
  const g = swEl('div', 'sw-dg');
  const box = (cls, lab, lines) => { const b = swEl('div', 'sw-db ' + cls); b.appendChild(swEl('div', 'sw-dl', lab)); lines.forEach((l) => b.appendChild(swEl('div', null, l))); return b; };
  g.append(
    box('up', 'Up days (' + r.up_years + ')', ['Closed ' + swPct(r.up_median_close) + ', best ' + swPct(r.up_max_close), 'Ran to ' + swPct(r.up_median_high) + ', max ' + swPct(r.up_max_high)]),
    box('dn', 'Down days (' + r.down_years + ')', ['Closed ' + swPct(r.dn_median_close) + ', worst ' + swPct(r.dn_worst_close), 'Fell to ' + swPct(r.dn_median_low) + ', worst ' + swPct(r.dn_worst_low)]),
    box('px', 'In price, from ' + swUsd(r.anchor), ['Typical ' + swUsd(r.typ_low) + ' – ' + swUsd(r.typ_high), 'Extreme ' + swUsd(r.ext_low) + ' – ' + swUsd(r.ext_high)])
  );
  el.append(h, g);
});

dash.draw('sw-rng', (el) => {
  const d = dash.data('swing_live'); el.replaceChildren();
  if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = d.status === 'error' ? 'The day ranges could not be built.' : '—'; return; }
  const rows = d.data.slice(0, 10);
  const span = Math.max(6, Math.ceil(Math.max(...rows.map((r) => Math.max(Math.abs(r.dn_worst_low || 0), Math.abs(r.up_max_high || 0))))));
  const at = (v) => 'calc(72px + (100% - 144px) * ' + (((v + span) / (2 * span))).toFixed(4) + ')';
  const k = (v) => (v == null ? '—' : '$' + (v / 1000).toFixed(1) + 'k');
  const put = (parent, cls, v, txt) => { const s = swEl('span', cls, txt); s.style.left = at(v); parent.appendChild(s); return s; };
  rows.forEach((r, i) => {
    const card = swEl('div', 'sr-card' + (i === 0 ? ' sr-today' : ''));
    const head = swEl('div', 'sr-head');
    const chip = swEl('span', 'sr-chip ' + (r.up_years >= 8 ? 'up' : r.up_years <= 4 ? 'dn' : 'mx'), r.up_years + ' of ' + r.years + ' up');
    chip.setAttribute('data-source', 'swing_live'); chip.setAttribute('data-field', 'up_years'); chip.setAttribute('data-where', 'date=' + r.date);
    head.append(swEl('span', 'sr-date', SM.fmtDayW(SM.parse(r.date)) + (i === 0 ? ' · today' : '')), chip, swEl('span', 'sr-start', (r.anchor_date ? 'from ' + SM.fmtDay(SM.parse(r.anchor_date)) + ' close ' : 'from ') + k(r.anchor)));
    const lpd = dash.data('live_price'); const nowPx = lpd.status === 'ok' && lpd.data.length ? Number(lpd.data[0].last) : null;
    const nowPct = i === 0 && nowPx && r.anchor ? Math.round((nowPx / r.anchor - 1) * 1000) / 10 : null;
    if (nowPct != null) {
      const where = nowPct > r.median_high ? 'above the typical high' : nowPct < r.median_low ? 'below the typical low' : 'inside the typical range';
      const nb = swEl('div', 'sr-nowline'); const strong = swEl('b', null, 'Now ' + swUsd(Math.round(nowPx)) + ' (' + swPct(nowPct) + ')');
      strong.setAttribute('data-source', 'live_price'); strong.setAttribute('data-field', 'last'); strong.setAttribute('data-row', '0');
      nb.append(strong, document.createTextNode(' · ' + where));
      head.appendChild(nb);
    }
    card.appendChild(head);
    const tr = swEl('div', 'sr-track');
    const ext = swEl('span', 'sr-ext'); ext.style.left = at(r.dn_worst_low); ext.style.width = 'calc((100% - 144px) * ' + ((r.up_max_high - r.dn_worst_low) / (2 * span)).toFixed(4) + ')'; tr.appendChild(ext);
    const typ = swEl('span', 'sr-typ'); typ.style.left = at(r.median_low); typ.style.width = 'calc((100% - 144px) * ' + ((r.median_high - r.median_low) / (2 * span)).toFixed(4) + ')'; tr.appendChild(typ);
    put(tr, 'sr-mid', 0);
    if (nowPct != null) put(tr, 'sr-now', Math.max(-span, Math.min(span, nowPct))).title = 'Live price ' + swUsd(Math.round(nowPx));
    if (r.dn_median_close != null) put(tr, 'sr-dot dn', r.dn_median_close).title = 'Median close on down days ' + swPct(r.dn_median_close);
    if (r.up_median_close != null) put(tr, 'sr-dot up', r.up_median_close).title = 'Median close on up days ' + swPct(r.up_median_close);
    const tl = put(tr, 'sr-lab sr-tl', r.median_low); tl.append(swEl('b', null, k(r.typ_low)), swEl('i', null, swPct(r.median_low)));
    const th = put(tr, 'sr-lab sr-th', r.median_high); th.append(swEl('b', null, k(r.typ_high)), swEl('i', null, swPct(r.median_high)));
    th.setAttribute('data-source', 'swing_live'); th.setAttribute('data-field', 'typ_high'); th.setAttribute('data-where', 'date=' + r.date);
    put(tr, 'sr-lab sr-el', r.dn_worst_low, k(r.ext_low) + ' ' + swPct(r.dn_worst_low));
    put(tr, 'sr-lab sr-eh', r.up_max_high, k(r.ext_high) + ' ' + swPct(r.up_max_high));
    card.appendChild(tr);
    const foot = swEl('div', 'sr-foot');
    foot.append(swEl('span', 'pos', 'Up days close ' + swPct(r.up_median_close) + ' (' + k(r.anchor * (1 + r.up_median_close / 100)) + ')'), swEl('span', 'neg', 'Down days close ' + swPct(r.dn_median_close) + ' (' + k(r.anchor * (1 + r.dn_median_close / 100)) + ')'));
    card.appendChild(foot);
    el.appendChild(card);
  });
});
