dash.calc('monthly_avg', {
  inputs: ['monthly'],
  title: 'Average return by calendar month',
  description: 'For each month: the mean and median of finished monthly returns across all years since 2013, and across the midterm years (2014, 2018, 2022 and the finished months of 2026), with how many of those years closed the month up.',
  fn: (monthly) => {
    const MID = [2014, 2018, 2022, 2026];
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const med = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
    const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
    return names.map((nm, i) => {
      const all = monthly.filter((r) => Number(r.month) === i + 1 && !r.partial).map((r) => Number(r.ret));
      const mid = monthly.filter((r) => Number(r.month) === i + 1 && !r.partial && MID.indexOf(Number(r.year)) >= 0);
      const mv = mid.map((r) => Number(r.ret));
      return {month: nm, avg_all: r1(all.length ? all.reduce((a, b) => a + b, 0) / all.length : null), median_all: r1(med(all)), up_all: all.filter((v) => v > 0).length, years_all: all.length,
        avg_mid: r1(mv.length ? mv.reduce((a, b) => a + b, 0) / mv.length : null), median_mid: r1(med(mv)), up_mid: mv.filter((v) => v > 0).length, years_mid: mv.length, mid_years: mid.map((r) => r.year).join(', ')};
    });
  }
});

dash.draw('month-avg', (tb) => {
  const d = dash.data('monthly_avg');
  if (SM.fail(tb, d, 7, 'monthly averages')) return;
  const pc = (v) => (v == null ? '—' : SM.pct(v) + '%');
  const nowM = new Date().getUTCMonth();
  tb.replaceChildren();
  d.data.forEach((r, i) => {
    const tr = document.createElement('tr'); tr.setAttribute('data-key', r.month);
    if (i === nowM) tr.style.boxShadow = 'inset 3px 0 0 #6aa8ff';
    const td = (txt, cls) => { const e = document.createElement('td'); e.textContent = txt; if (cls) e.className = cls; tr.appendChild(e); };
    td(r.month + (i === nowM ? ' · now' : ''), 'nw');
    td(pc(r.avg_all), 'n ' + SM.cls(r.avg_all));
    td(pc(r.median_all), 'n ' + SM.cls(r.median_all));
    td(r.up_all + ' / ' + r.years_all, 'n');
    td(pc(r.avg_mid), 'n ' + SM.cls(r.avg_mid));
    td(pc(r.median_mid), 'n ' + SM.cls(r.median_mid));
    td(r.up_mid + ' / ' + r.years_mid, 'n');
    tb.appendChild(tr);
  });
});
