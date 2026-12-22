dash.draw('roadmap', (el) => {
  const d = dash.data('roadmap'); if (!SM.ok(el, d, 'roadmap') || !Array.isArray(d.data)) return;
  el.replaceChildren();
  const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const tone = (b) => (/^Long/.test(b) ? 'rm-long' : /short/i.test(b) ? 'rm-short' : /^Cover/.test(b) ? 'rm-cover' : 'rm-flat');
  const today = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
  const left = d.data.filter((r) => r.end >= today);
  if (!left.length) { el.textContent = 'The roadmap has run out. Ask Claude for a new one.'; return; }
  left.forEach((r) => {
    const card = mk('div', 'rm-step ' + tone(r.bias));
    const head = mk('div', 'rm-head');
    const dt = mk('div', 'rm-dates', r.dates); dt.setAttribute('data-source', 'roadmap'); dt.setAttribute('data-field', 'dates'); dt.setAttribute('data-where', 'phase=' + r.phase);
    const b = mk('span', 'rm-bias', r.bias); b.setAttribute('data-source', 'roadmap'); b.setAttribute('data-field', 'bias'); b.setAttribute('data-where', 'phase=' + r.phase);
    head.append(dt, b); card.append(head);
    const c = mk('div', 'rm-cal', r.calendar); c.setAttribute('data-source', 'roadmap'); c.setAttribute('data-field', 'calendar'); c.setAttribute('data-where', 'phase=' + r.phase); card.append(c);
    const p = mk('div', 'rm-plan', r.plan); p.setAttribute('data-source', 'roadmap'); p.setAttribute('data-field', 'plan'); p.setAttribute('data-where', 'phase=' + r.phase); card.append(p);
    el.appendChild(card);
  });
});
