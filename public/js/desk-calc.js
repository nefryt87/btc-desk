// desk-calc.js: the two live calculations every page shares. The engines do the work; this only hands them the data.
dash.calc('plan_now', {
  inputs: ['plan_rules', 'market', 'hl_account', 'valuation'],
  fn: (plan_rules, market, acct, valuation) => {
    const g = (k) => acct.find((r) => r.kind === k), real = valuation.find((r) => r.slug === 'realized');
    return PlanEngine.evaluate({rules: plan_rules[0], market: market[0], now: Date.now(), realized: real ? Number(real.value) : null,
      account: {equity: g('equity') ? g('equity').value : 0, pnl: g('pnl') || null, positions: acct.filter((r) => r.kind === 'position')}});
  }
});
dash.calc('nas_now', { inputs: ['nas_daily', 'market', 'm15', 'nas_vix'], fn: (daily, market, m15, vix) => NasEngine.run({daily: daily, m15: m15[0].XYZ100, h1: market[0].XYZ100.h1, px: market[0].XYZ100.px, vix: vix[0] ? vix[0].close : null, vixDate: vix[0] ? vix[0].date : null, now: Date.now()}) });
