// runtime.js: a small stand-alone runtime for the BTC desk page.
// It gives the page scripts the same `dash` API they were written for
// (data, draw, onData, calc, loader, refresh, params), reading datasets
// from /data/*.json and live prices straight from the Hyperliquid API.
(function () {
  'use strict';
  const HL = 'https://api.hyperliquid.xyz/info';
  const WALLET = '0xD6c315Baff6A0dAE85fce70A001C7445a86e9028';
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('btcdesk:' + k)); localStorage.setItem('btcdesk:' + k, JSON.stringify(v)); } catch (e) { return null; } };

  const LIVE_KINDS = ['call', 'account', 'market', 'daily', 'm15'];
  const sources = {};      // id -> {kind, url | call}
  const state = {};        // id -> {status, data, message, meta, columns, refreshing, truncated}
  const loaders = {};      // id -> fn({answer})
  const calcs = {};        // id -> {inputs, fn}
  const draws = {};        // name -> fn(el)
  const onDataFns = [];
  let params = {};
  let ver = 0;             // bumps on every data change

  const empty = (status, msg) => ({status, data: [], message: msg || '', meta: [], columns: [], refreshing: false, truncated: false});

  // ---------- Hyperliquid -> Crypto.com-shaped answers (what the page's loaders read) ----------
  // one shared request per question for 25 s, and a retry when Hyperliquid says "too many requests"
  const seen = new Map(), wait = (t) => new Promise((r) => setTimeout(r, t));
  async function ask(body, n) {
    const r = await fetch(HL, {method: 'POST', headers: {'Content-Type': 'application/json'}, body});
    if (r.status === 429 && n < 3) { await wait(3000 * (n + 1)); return ask(body, n + 1); }
    if (!r.ok) throw new Error('Hyperliquid ' + r.status); return r.json();
  }
  function post(body, key) {
    const b = JSON.stringify(body), k = key || b, hit = seen.get(k);
    if (hit && Date.now() - hit.at < 25e3) return hit.p;
    const p = ask(b, 0); seen.set(k, {at: Date.now(), p}); p.catch(() => seen.delete(k)); return p;
  }
  const IV = {'15m': ['15m', 15 * 60e3], '1h': ['1h', 3600e3], '4h': ['4h', 4 * 3600e3], '1D': ['1d', 86400e3], '7D': ['1w', 7 * 86400e3]};
  async function candles(tf, n, coin) {
    const [iv, ms] = IV[tf]; const now = Date.now();
    const all = tf === '1h' ? 400 : 300;   // every reader of a timeframe shares the same candles
    const k = await post({type: 'candleSnapshot', req: {coin: coin || 'BTC', interval: iv, startTime: now - ms * all, endTime: now}}, 'k:' + (coin || 'BTC') + iv);
    const from = now - ms * (n || 300);
    return k.filter((c) => c.t >= from).map((c) => ({t: c.t, o: +c.o, h: +c.h, l: +c.l, c: +c.c, v: +c.v}));
  }
  // everything the plan engine needs for both markets, in one read
  async function market() {
    const one = async (coin) => {
      const [meta, ctx] = await post({type: 'metaAndAssetCtxs', dex: coin.includes(':') ? 'xyz' : ''});
      const px = +ctx[meta.universe.findIndex((u) => u.name === coin)].markPx;
      const [h1, h4, d1] = await Promise.all([candles('1h', 400, coin), candles('4h', 200, coin), candles('1D', 60, coin)]);
      const ago = h1.find((k) => k.t >= Date.now() - 24 * 3600e3);
      return {px: (Date.now() - Live.at < 10e3 && Live.px[coin.replace('xyz:', '')]) || px, open24: ago ? ago.o : null, chg24: ago ? (px / ago.o - 1) * 100 : null, h1, h4, d1};
    };
    const [BTC, XYZ100] = await Promise.all([one('BTC'), one('xyz:XYZ100')]);
    return [{BTC, XYZ100}];
  }
  const m15 = async () => { const [BTC, XYZ100] = await Promise.all([candles('15m', 300, 'BTC'), candles('15m', 300, 'xyz:XYZ100')]); return [{BTC, XYZ100}]; };
  const daily = async () => Promise.all(['BTC', 'ETH', 'SOL'].map(async (coin) => ({coin: coin, k: await candles('1D', 300, coin)})));
  async function callAnswer(call) {
    if (call.tool === 'get_candlestick') {
      const rows = await candles(call.args.timeframe, 300);
      return JSON.stringify({data: rows.map((r) => Object.assign({timestamp: r.t}, r))});
    }
    if (call.tool === 'get_ticker') {
      const coin = call.args.coin || 'BTC';
      const [meta, ctx] = await post({type: 'metaAndAssetCtxs', dex: coin.includes(':') ? coin.split(':')[0] : ''});
      const i = meta.universe.findIndex((u) => u.name === coin); const c = ctx[i];
      const h1 = await candles('1h', 25, coin);
      const last = +c.markPx, prev = h1.length ? h1[0].o : +c.prevDayPx;   // price 24 hours ago
      return JSON.stringify({data: [{i: call.args.instrument_name, a: last, h: Math.max(...h1.map((r) => r.h), last), l: Math.min(...h1.map((r) => r.l), last), c: last / prev - 1, t: Date.now()}]});
    }
    throw new Error('Unknown live call ' + call.tool);
  }

  // ---------- loading ----------
  async function load(id) {
    const src = sources[id];
    if (!src) { state[id] = empty('missing', 'No dataset named ' + id); return; }
    const prev = state[id];
    state[id] = prev && prev.status === 'ok' ? Object.assign({}, prev, {refreshing: true}) : empty('loading');
    try {
      let rows, meta = [];
      if (src.kind === 'file') {
        const j = await fetch(src.url + '?v=' + (window.__DATA_VERSION__ || '')).then((r) => { if (!r.ok) throw new Error(src.url + ' ' + r.status); return r.json(); });
        rows = Array.isArray(j) ? j : j.rows; meta = j.meta || [];
      } else if (src.kind === 'call') {
        const answer = await callAnswer(src.call);
        rows = loaders[id] ? loaders[id]({answer}) : JSON.parse(answer).data;
      } else if (src.kind === 'store') {
        const doc = LS('doc:' + src.path); rows = doc ? [doc] : [];
      } else if (src.kind === 'market') {
        rows = await market();
      } else if (src.kind === 'm15') {
        rows = await m15();
      } else if (src.kind === 'daily') {
        rows = await daily();
      } else if (src.kind === 'account') {
        rows = await account();
        // 1% of live equity is the default risk until a figure is typed in
        if (!(LS('params') || {}).risk && rows[0] && rows[0].value > 0) params = Object.assign({}, params, {risk: Math.round(rows[0].value * 0.01)});
      }
      state[id] = {at: Date.now(), status: 'ok', data: rows, message: '', meta, columns: rows && rows[0] ? Object.keys(rows[0]) : [], refreshing: false, truncated: false};
    } catch (e) {
      console.error('[dash] ' + id, e);
      state[id] = prev && prev.status === 'ok' ? Object.assign({}, prev, {refreshing: false}) : empty('error', String(e.message || e));
      if (LIVE_KINDS.indexOf(src.kind) >= 0 && !(prev && prev.status === 'ok')) setTimeout(() => load(id), 10e3);
    }
    ver++; schedule();
  }

  async function account() {
    const out = [];
    // realized result after fees and funding: today and this week in Central time (UTC-6 in winter)
    const now = Date.now(), ct = now - 6 * 3600e3, day0 = Math.floor(ct / 864e5) * 864e5, wk0 = day0 - ((new Date(day0).getUTCDay() + 6) % 7) * 864e5;
    const pages = async (type, cap) => { let all = [], t = wk0 + 6 * 3600e3; for (let i = 0; i < 6; i++) { const x = await post({type: type, user: WALLET, startTime: t}); all = all.concat(x); if (x.length < cap) break; t = x[x.length - 1].time + 1; } return all; };   // the API returns a limited batch at a time
    const fills = await pages('userFillsByTime', 2000), fund = await pages('userFunding', 500);
    const net = (t0) => fills.reduce((a, f) => a + (f.time >= t0 ? +f.closedPnl - +f.fee : 0), 0) + fund.reduce((a, f) => a + (f.time >= t0 ? +f.delta.usdc : 0), 0);
    out.push({kind: 'pnl', coin: 'USDC', day: net(day0 + 6 * 3600e3), week: net(wk0 + 6 * 3600e3)});
    for (const dex of ['', 'xyz']) {
      const s = await post({type: 'clearinghouseState', user: WALLET, dex});
      const ords = await post({type: 'frontendOpenOrders', user: WALLET, dex});
      s.assetPositions.forEach((p) => { const q = p.position; out.push({kind: 'position', coin: q.coin, size: +q.szi, entry: +q.entryPx, upnl: +q.unrealizedPnl, liq: q.liquidationPx == null ? null : +q.liquidationPx, value: +q.positionValue}); });
      ords.forEach((o) => out.push({reduce: o.reduceOnly, tpsl: !!o.isPositionTpsl, kind: 'order', coin: o.coin, side: o.side === 'B' ? 'Buy' : 'Sell', size: +o.sz, price: +o.limitPx, type: o.orderType, trigger: o.triggerPx ? +o.triggerPx : null}));
    }
    out.filter((r) => r.kind === 'position').forEach((p) => Object.assign(p, PlanEngine.stopInfo(p, out.filter((r) => r.kind === 'order'))));
    const sp = await post({type: 'spotClearinghouseState', user: WALLET});
    const usdc = sp.balances.find((b) => b.coin === 'USDC');
    out.unshift({kind: 'equity', coin: 'USDC', value: usdc ? +usdc.total : 0});
    return out;
  }

  function calcState(id) {
    const c = calcs[id];
    if (c.ver === ver && c.pver === JSON.stringify(params)) return c.state;
    const ins = c.inputs.map((i) => dash.data(i));
    const bad = ins.find((d) => d.status !== 'ok');
    let st;
    if (bad) st = {status: bad.status === 'missing' ? 'error' : bad.status, data: null, message: bad.message, meta: [], columns: [], refreshing: false, truncated: false};
    else {
      try {
        const v = c.fn.apply(null, ins.map((d) => d.data));
        st = {status: 'ok', data: v, message: '', meta: [], columns: Array.isArray(v) && v[0] && typeof v[0] === 'object' ? Object.keys(v[0]) : [], refreshing: ins.some((d) => d.refreshing), truncated: false};
      } catch (e) { console.error('[dash] calc ' + id, e); st = {status: 'error', data: null, message: String(e.message || e), meta: [], columns: [], refreshing: false, truncated: false}; }
    }
    c.ver = ver; c.pver = JSON.stringify(params); c.state = st;
    return st;
  }

  // ---------- marks: fill plain value elements that no script draws ----------
  const fmt = (v) => typeof v === 'number' ? (Number.isInteger(v) ? d3.format(',')(v) : d3.format(',.2~f')(v)) : v == null ? '—' : String(v);
  function whereMatch(row, where) {
    return where.split('&').every((p) => { const [k, v] = p.split('=').map(decodeURIComponent); return String(row[k]) === v; });
  }
  function fillMarks() {
    document.querySelectorAll('[data-source][data-field]:not([data-draw])').forEach((el) => {
      if (el.closest('thead') || el.tagName === 'TH') return;
      const rowSel = el.getAttribute('data-row'), where = el.getAttribute('data-where');
      if (rowSel == null && where == null) return;
      // page scripts tag their own drawn elements with data-source/field too: only fill empty placeholders
      const cur = el.textContent.trim(); if (cur && cur !== '—' && !el.hasAttribute('data-auto')) return;
      el.setAttribute('data-auto', '');
      const d = dash.data(el.getAttribute('data-source'));
      if (d.status !== 'ok' || !Array.isArray(d.data)) { el.textContent = '—'; return; }
      const r = where != null ? d.data.find((x) => whereMatch(x, where)) : d.data[+rowSel];
      el.textContent = r ? fmt(r[el.getAttribute('data-field')]) : '—';
    });
  }

  // ---------- rendering ----------
  let queued = false;
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(render); }
  function runDraw(name) {
    const fn = draws[name]; if (!fn) return;
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { try { fn(el); } catch (e) { console.error('[dash] draw ' + name, e); } });
  }
  function render() {
    queued = false;
    Object.keys(draws).forEach(runDraw);
    onDataFns.forEach((fn) => { try { fn(); } catch (e) { console.error('[dash] onData', e); } });
    fillMarks();
    document.querySelectorAll('[data-draw]').forEach((el) => { if (!draws[el.getAttribute('data-draw')] && !el.textContent.trim()) el.textContent = '—'; });
  }

  const dash = {
    data(id) {
      if (calcs[id]) return calcState(id);
      if (!state[id]) { state[id] = empty('loading'); load(id); }
      return state[id];
    },
    draw(name, fn) { if (fn) { draws[name] = fn; schedule(); } else runDraw(name); },
    onData(fn) { onDataFns.push(fn); schedule(); },
    calc(id, spec) { calcs[id] = {inputs: spec.inputs || [], fn: spec.fn, ver: -1}; },
    loader(id, spec) { loaders[id] = spec.fn; },
    refresh(id) { if (sources[id]) load(id); },
    params() { return params; },
    setParams(p) { params = Object.assign({}, params, p); LS('params', params); ver++; schedule(); },
    resetParams() { params = Object.assign({}, window.__DEFAULT_PARAMS__ || {}); LS('params', null); ver++; schedule(); },
    setLink() {},
    colors: ['var(--cds-chart-categorical-1)', 'var(--cds-chart-categorical-2)', 'var(--cds-chart-categorical-3)', 'var(--cds-chart-categorical-4)'],
  };

  // The page's liquidation paste box saves through claude.use('db'); keep it in this browser.
  window.claude = {use: async (what) => what === 'db' ? {doc: (path) => ({set: async (obj) => { LS('doc:' + path, obj); }, get: async () => LS('doc:' + path)})} : null};

  window.dash = dash;
  window.__initDash = function (manifest, defaults) {
    Object.assign(sources, manifest.sources);
    window.__DATA_VERSION__ = manifest.version; window.__DATA_ASOF__ = manifest.asof || [];
    window.__DEFAULT_PARAMS__ = defaults || {};
    params = Object.assign({}, defaults || {}, LS('params') || {});
  };
  // ---------- streaming prices ----------
  // Hyperliquid's websocket sends every price change. If it can't connect, prices are read every 5 seconds instead.
  const NAMES = {'BTC': 'BTC', 'xyz:XYZ100': 'XYZ100'}, fns = [];
  const Live = window.Live = {px: {}, ctx: {}, at: 0, mode: 'poll', on: (f) => fns.push(f)};
  let ws = null, retry = 2000, touched = 0, lastDraw = 0;
  function price(coin, px, ctx) {
    const k = NAMES[coin]; if (!k || !(px > 0)) return; Live.px[k] = px; if (ctx) Live.ctx[k] = {funding: +ctx.funding, oi: +ctx.openInterest}; Live.at = Date.now();
    const m = state.market && state.market.status === 'ok' ? state.market.data[0][k] : null, q = state.m15 && state.m15.status === 'ok' ? state.m15.data[0][k] : null;
    if (m) { m.px = px; if (m.open24) m.chg24 = (px / m.open24 - 1) * 100; }
    const put = (c, len) => { const x = c && c[c.length - 1]; if (x && Date.now() < x.t + len) { x.c = px; x.h = Math.max(x.h, px); x.l = Math.min(x.l, px); } };
    if (m) { put(m.h1, 3600e3); put(m.h4, 4 * 3600e3); put(m.d1, 864e5); } put(q, 15 * 60e3);
    fns.forEach((f) => { try { f(k); } catch (e) { console.error(e); } });
  }
  function connect() {
    try { ws = new WebSocket('wss://api.hyperliquid.xyz/ws'); } catch (e) { return; }
    ws.onopen = () => { retry = 2000; Object.keys(NAMES).forEach((coin) => ws.send(JSON.stringify({method: 'subscribe', subscription: {type: 'activeAssetCtx', coin: coin}}))); };
    ws.onmessage = (e) => { try { const j = JSON.parse(e.data); if (j.channel === 'activeAssetCtx') { Live.mode = 'stream'; price(j.data.coin, +j.data.ctx.markPx, j.data.ctx); } } catch (x) {} };
    ws.onclose = () => { Live.mode = 'poll'; setTimeout(connect, retry); retry = Math.min(60e3, retry * 2); };
  }
  async function poll() {
    if (document.hidden || Date.now() - Live.at < 8000) return;
    try { for (const dex of ['', 'xyz']) { const r = await ask(JSON.stringify({type: 'allMids', dex}), 3); Object.keys(NAMES).forEach((c) => { if (r[c] && c.includes(':') === !!dex) price(c, +r[c]); }); } } catch (e) {}
  }
  if (document.currentScript) document.addEventListener('DOMContentLoaded', () => { connect(); poll(); setInterval(poll, 5000); setInterval(() => { if (ws && ws.readyState === 1) ws.send('{"method":"ping"}'); }, 40e3); });
  // redraw what depends on price every few seconds, but never under a finger
  document.addEventListener('pointerdown', () => { touched = Date.now(); });
  Live.on(() => { const now = Date.now(); if (document.hidden || now - lastDraw < 4000 || now - touched < 1500) return; lastDraw = now; ver++; ['d-stand', 'd-now', 'd-pos', 'd-next', 'd-setups', 'd-chart', 'd-levels', 'lv-call', 'lv-pos', 'lv-setups', 'lv-list', 'lv-plan', 'lv-chart', 'lv-levels', 'lv-tf', 'lv-trend', 'lv-bounce', 'lv-score'].forEach(runDraw); });

  // how old the daily data is, and a reload when a newer build is out. A fresh build can still carry an old source, so each source's own date is checked too
  function stamp() {
    const el = document.getElementById('site-stamp'); if (!el) return;
    const h = (Date.now() - Date.parse(el.getAttribute('data-built'))) / 3600e3;
    const at = new Date(el.getAttribute('data-built')).toLocaleString('en-US', {timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
    const old = (window.__DATA_ASOF__ || []).filter((s) => (Date.now() - Date.parse(s.date)) / 864e5 > s.max_days).map((s) => s.name + ' is from ' + new Date(s.date).toLocaleDateString('en-US', {timeZone: 'UTC', month: 'short', day: 'numeric'}));
    el.classList.toggle('stale', h > 14 || old.length > 0);
    el.textContent = (h > 14 ? '⚠ Daily data is ' + Math.round(h) + ' h old (built ' : 'Daily data built ' + (h < 1 ? 'under an hour' : Math.round(h) + ' h') + ' ago (') + at + ' CT) · prices, setups, levels and account are live' + (old.length ? ' · ⚠ ' + old.join(', ') : '');
  }
  async function newer() {
    stamp();
    if (document.hidden || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
    try {
      const v = (await fetch('data/version.json', {cache: 'no-store'}).then((r) => r.json())).version;
      // reload once per build, so a cached page can never loop
      if (v && v > window.__DATA_VERSION__ && LS('reloaded') !== v) { LS('reloaded', v); location.reload(); }
    } catch (e) {}
  }
  document.addEventListener('DOMContentLoaded', stamp);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) newer(); });
  setInterval(newer, 10 * 60e3);
  window.addEventListener('resize', () => schedule());
  // live sources refresh every 60 s while the tab is visible
  setInterval(() => { if (document.hidden) return; Object.keys(sources).forEach((id) => { if (LIVE_KINDS.indexOf(sources[id].kind) >= 0) { if (state[id]) load(id); } }); }, 60e3);
})();
