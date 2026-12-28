// Setups removed on Dec 28, 2026 because they failed the re-test (PROTOCOL.md). Kept only so nas_retest.js can be run again.
const max = (a) => Math.max.apply(null, a);
module.exports = [
    {id: 'WEAK', name: 'Weak close', risk: 0.5, sig: (x, i) => x.ibs[i] < 0.2, stop: (x, b, i) => b[i].c - 3 * x.atr[i], exit: (x, b, i) => b[i].c > b[i - 1].h, days: 7,
      rule: 'Buy the 3 pm CT close when it is in the bottom fifth of the day\u2019s range. Sell on a close above the previous day\u2019s high, or after 7 sessions. Stop three daily ATRs under the entry.', grade: 'Passed, small edge', ev: '527 trades since 2010, after costs: +0.32% average, 72% won. 1986\u20132009: only +0.10%.'},
    {id: 'TREND', name: '100-day breakout', risk: 0.5, sig: (x, i, b) => b[i].c > x.sma(200)[i] && b[i].c > max(x.c.slice(i - 100, i)), stop: (x, b, i) => b[i].c - 4 * x.atrc[i], onClose: true, trail: 4, exit: () => false, days: 9999,
      rule: 'Buy a close above the highest close of the last 100 sessions, while above the 200-day average. The stop trails four average daily moves under the best close, and only a close through it counts.', grade: 'Passed out of sample', ev: '87 trades since 2010, after costs: +0.37% average, 44% won, a few big winners.'}
];
