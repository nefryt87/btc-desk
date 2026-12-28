// node tests/plan-engine.test.js : made-up price paths, one per rule, checked against the plan's wording.
const E = require('../public/js/plan-engine.js'), assert = require('assert'), H = 3600e3, D = 24 * H;
const rules = require('../public/data/plan_rules.json').rows[0], T = (s) => Date.parse(s + ':00-06:00');
const mk = (now, len, n, f) => { const last = Math.floor(now / len) * len; return Array.from({length: n}, (_, i) => { const t = last - (n - 1 - i) * len, x = f(t, n - 1 - i); return Object.assign({t, v: 10}, x); }); };
const flat = (p, w) => () => ({o: p, h: p + w, l: p - w, c: p});
const market = (now, p, w, o) => Object.assign({px: p, chg24: 0, h1: mk(now, H, 400, flat(p, w / 4)), h4: mk(now, 4 * H, 200, flat(p, w / 2)), d1: mk(now, D, 60, flat(p, w))}, o || {});
const run = (now, b, x, acct) => E.evaluate({rules, now, realized: 49700, market: {BTC: market(now, 45000, 1000, b), XYZ100: market(now, 27500, 300, x)}, account: Object.assign({equity: 10000, positions: [], pnl: {day: 0, week: 0}}, acct)});
const tr = (r, id) => r.trades.find((t) => t.id === id);
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

const downDay = (now) => mk(now, D, 60, (t, a) => a === 1 ? {o: 27500, h: 27550, l: 27100, c: 27200} : flat(27500, 300)());
ok('Nasdaq down day on Dec 29: go; stop under 10-session low and at least one daily ATR', () => { const now = T("2026-12-29T19:00"), r = run(now, {}, {d1: downDay(now), px: 27200}), t = tr(r, "NAS-JAN"), s = t.setup; assert.equal(t.state, 'go'); assert(s.stop < 27100); assert(s.entry - s.stop >= r.market.XYZ100.atrD - 1e-6); });
ok('Nasdaq down day before Dec 28 does not count', () => { const now = T('2026-12-22T19:00'); assert.equal(tr(run(now, {}, {d1: downDay(now), px: 27200}), 'NAS-JAN').state, 'later'); });
ok('Friday\'s fall does not count on Monday Dec 28 morning', () => { const now = T('2026-12-28T08:00'); assert.equal(tr(run(now, {}, {d1: downDay(now), px: 27200}), 'NAS-JAN').state, 'wait'); });
ok('Nasdaq trigger on New Year\'s Day: blocked', () => { const now = T('2027-01-01T10:00'); assert.equal(tr(run(now, {}, {d1: downDay(now), px: 27200}), 'NAS-JAN').state, 'blocked'); });
ok('Nasdaq daily close under 25,800: off', () => { const now = T('2027-01-06T19:00'); assert.equal(tr(run(now, {}, {d1: mk(now, D, 60, (t, a) => a === 1 ? {o: 26000, h: 26100, l: 25600, c: 25700} : flat(26200, 200)()), px: 25700}), 'NAS-JAN').state, 'off'); });
ok('BTC-JAN at entry time: go above the VWAP, off below it, missed later', () => { const a = T('2026-12-31T18:05'); assert.equal(tr(run(a, {px: 45200}), 'BTC-JAN').state, 'go'); assert.equal(tr(run(a, {px: 44800}), 'BTC-JAN').state, 'off'); assert.equal(tr(run(T('2027-01-01T09:00'), {px: 45200}), 'BTC-JAN').state, 'missed'); assert.equal(tr(run(T('2026-12-31T12:00'), {px: 45200}), 'BTC-JAN').state, 'wait'); });
const P = (o) => Object.assign({coin: 'BTC', size: 1.56, entry: 45128, value: 70400, has_stop: true}, o);
ok('7x off-plan position with no stop: three red flags', () => { const r = run(T('2026-12-22T10:00'), {}, {}, {positions: [P({has_stop: false})]}); assert.equal(r.tone, 'bad'); const b = r.guard.filter((g) => !g.ok).map((g) => g.label); assert.deepEqual(b, ['Leverage', 'Stops', 'BTC long']); });
ok('open Nasdaq plan long is recognised', () => { const r = run(T('2027-01-12T10:00'), {}, {}, {positions: [P({coin: 'xyz:XYZ100', size: 0.06, value: 1650})]}); assert.equal(tr(r, 'NAS-JAN').state, 'open'); assert.equal(r.tone, 'wait'); });
ok('oversized plan position is flagged', () => { const r = run(T('2027-01-12T10:00'), {}, {}, {positions: [P({coin: 'xyz:XYZ100', size: 0.5, value: 13750})]}); assert(r.guard.some((g) => !g.ok && g.label === 'NAS-JAN size')); });
ok('BTC-JAN held through a daily close under the VWAP: exit now', () => { const now = T('2027-01-03T19:00'), r = run(now, {d1: mk(now, D, 60, (t, a) => a === 1 ? {o: 45000, h: 45100, l: 44000, c: 44100} : flat(45000, 1000)())}, {}, {positions: [P({size: 0.04, value: 1800})]}); assert(/^Exit now/.test(tr(r, 'BTC-JAN').need)); assert.equal(r.tone, 'bad'); });
ok('after Jan 31: plan ended', () => assert(/ended/.test(run(T('2027-02-02T10:00')).call)));
ok('realized price is a BTC level only', () => { const r = run(T('2026-12-22T10:00')); assert(r.market.BTC.levels.some((l) => /^realized price/.test(l.name) && l.px === 49700 && l.side === 'above')); assert(!r.market.XYZ100.levels.some((l) => /realized/.test(l.name))); });

const V = (o) => Object.assign({coin: 'BTC', side: 'Buy', size: 1.56, type: 'Stop Market', trigger: 50000, reduce: true, tpsl: false}, o), sh = {coin: 'BTC', size: -1.56, entry: 48500, value: 1.56 * 49000};
ok('a take-profit is not a stop', () => assert.equal(E.stopInfo(sh, [V({type: 'Take Profit Market', trigger: 47000})]).has_stop, false));
ok('a stop on the wrong side, the wrong coin or not reduce-only does not count', () => { assert(!E.stopInfo(sh, [V({side: 'Sell'})]).has_stop); assert(!E.stopInfo(sh, [V({trigger: 48000})]).has_stop); assert(!E.stopInfo(sh, [V({coin: 'ETH'})]).has_stop); assert(!E.stopInfo(sh, [V({reduce: false})]).has_stop); });
ok('a full stop counts, with its loss', () => { const r = E.stopInfo(sh, [V({})]); assert(r.has_stop && r.stop_px === 50000); assert(Math.abs(r.stop_loss - 1.56 * 1500) < 1e-6); });
ok('a position stop with size 0 covers everything', () => assert(E.stopInfo(sh, [V({size: 0, tpsl: true})]).has_stop));
ok('a stop on half the size is not a stop', () => { const r = E.stopInfo(sh, [V({size: 0.78})]); assert(!r.has_stop && Math.abs(r.stop_cover - 0.5) < 1e-9); });
ok('losing more than 2% at the stops is flagged', () => { const r = run(T('2026-12-29T10:00'), {}, {}, {positions: [Object.assign({}, sh)], orders: [V({})]}); assert(r.guard.some((g) => g.label === 'Loss if stopped' && !g.ok)); });
ok('New Year long is half risk', () => { const s = tr(run(T('2026-12-31T18:05'), {px: 45200}), 'BTC-JAN').setup; assert.equal(s.risk, 50); });
const S = require('../public/js/signal-engine.js'), D0 = Date.UTC(2026, 9, 1), days = (n, f) => Array.from({length: n}, (_, i) => Object.assign({t: D0 + i * D}, f(i)));
const quiet = () => ({o: 100, h: 102, l: 98, c: 100});
ok('breakout: waits, then signals on a close over the 20-day high', () => { const a = days(60, quiet), n = D0 + 60 * D; assert.equal(S.breakout(a, n, 100).state, 'wait'); assert.equal(S.breakout(a, n, 100).trigger, 102); const b = days(60, (i) => i === 59 ? {o: 100, h: 106, l: 100, c: 105} : quiet()); const r = S.breakout(b, n, 105); assert.equal(r.state, 'signal'); assert(r.stop < 98 && r.stop > 92); });
ok('breakout: a wick over the high is not enough, and an open candle is ignored', () => { const n = D0 + 60 * D; assert.equal(S.breakout(days(60, (i) => i === 59 ? {o: 100, h: 110, l: 99, c: 101} : quiet()), n, 101).state, 'wait'); assert.equal(S.breakout(days(61, (i) => i === 60 ? {o: 100, h: 110, l: 99, c: 109} : quiet()), n + 3600e3, 109).state, 'wait'); });
ok('breakout: paper trade scored from Dec 28 only', () => { const go = (x) => days(130, (i) => i === x ? {o: 100, h: 106, l: 100, c: 105} : i === x + 1 ? {o: 105, h: 105, l: 80, c: 82} : quiet()); const n = D0 + 130 * D; assert.equal(S.breakout(go(70), n, 100).paper.length, 0); const p = S.breakout(go(95), n, 100).paper; assert.equal(p.length, 1); assert(p[0].r < -1 && p[0].r > -1.2); });
console.log(n + ' checks passed');
