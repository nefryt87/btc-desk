# Re-test, Dec 28, 2026. Written before any result was seen.

**Engines:** `nas-engine.js`, `plan-engine.js` and `signal-engine.js`, as deployed. Data: Nasdaq-100 daily bars from Oct 1985, Coinbase BTC, ETH and SOL.
**Costs:** 0.12% round trip (fees and slippage) plus 0.03% funding per calendar day held. If a stop and a target are both inside one bar, the stop counts.
**Split:** choose on signals before 2010, judge once on 2010-2026. Caveat: the five setups themselves were picked on Dec 28 with 2010-2026 already seen, so only the new variations get a clean judgment.

## Bar 1: does a live setup stay?
At least 100 trades (all years), average R above 0 before 2010 and from 2010, average return above random entries held as long, and a 90% month-block bootstrap range above 0.

## Bar 2: does a new entry, stop or exit replace the current one?
Per setup, the variation with the best t-stat of R per signal before 2010 (at least 60 fills) is judged once on 2010-2026. A missed fill counts as a signal with 0R.
It replaces the current rule only if it earns more R a year and the one-sided p-value is under 0.01 (0.05 shared across five setups).

## Bar 3: does a filter help?
Per setup, the filter with the best kept-minus-skipped gap before 2010 is judged once. It must have at least 30 trades on each side from 2010 and p under 0.01.

## Bar 4: is a calendar day or window real?
A day is green or red only if its up rate differs from normal in the same direction in both halves of the history AND it passes a false-discovery check across all days of that market (10%).
Weaker: "lean" needs both halves to agree and p under 0.10; it is shown in a pale shade. All others are gray. The whole calendar is also scored walk-forward: each year predicted only from the years before it.

# Day outlook (added Dec 28, 2026, before its results were seen)
**Odds of a green close.** Combine, in log-odds, the normal up rate, the weekday's up rate and the calendar date's up rate (that date and two days either side). Each is pulled toward normal by a shrink strength chosen on older data only (BTC before 2020, Nasdaq before 2006). Judge once on the newer data, each year predicted only from earlier years.
It counts as a real edge only if it beats the plain up rate on squared error, with a 90% month-block bootstrap range above 0. Otherwise the page still shows the odds, says they are close to a coin flip, and stays pale.
**Range.** Topside = the day's high against the prior close, downside = the day's low against the prior close, both scaled by the average true range of the last 20 days, by weekday. The usual range is the median (about half of days go further). The wide range is the 90th percentile (about 1 in 10 goes further).
It passes if, on newer data, 45-55% of days go past the usual lines and 7-13% past the wide lines.
