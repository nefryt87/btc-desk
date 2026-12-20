SM.hmode = 'all';
dash.calc('monthly_mid', { inputs: ['monthly'], title: 'Midterm and bear-year monthly medians', description: 'Median, average and green count of each calendar month in 2014, 2018 and 2022: the midterm years, which were also the bear-market years of their cycles.', fn: (monthly) => {
  const Y = [2014, 2018, 2022]; const out = [];
  for (let mo = 1; mo <= 12; mo++) {
    const v = monthly.filter((r) => Y.includes(Number(r.year)) && Number(r.month) === mo && !r.partial).map((r) => Number(r.ret)).sort((a, b) => a - b);
    if (!v.length) continue;
    const n = v.length, med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    out.push({month: mo, median: Math.round(med * 10) / 10, avg: Math.round(v.reduce((s, x) => s + x, 0) / n * 10) / 10, green: v.filter((x) => x > 0).length, cases: n, years: Y.map((y) => { const r = monthly.find((q) => Number(q.year) === y && Number(q.month) === mo); return y + ': ' + (r ? (Number(r.ret) > 0 ? '+' : '') + r.ret + '%' : '—'); }).join(', ')});
  }
  return out;
} });
document.querySelectorAll('.hm-toggle button').forEach((b) => b.addEventListener('click', () => {
  SM.hmode = b.getAttribute('data-hmode');
  document.querySelectorAll('.hm-toggle button').forEach((o) => { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  document.querySelectorAll('.hm-note').forEach((p) => { p.hidden = SM.hmode !== 'mid'; });
  dash.draw('heatmap');
}));
