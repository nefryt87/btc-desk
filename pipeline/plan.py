# plan.py: plan refresh on Dec 17, 2026 (2:40 pm CT). BTC 46,065 after reclaiming the 45.0k weekly VWAP and tagging 46,474;
# XYZ100 27,321 after breaking the 26,700 range top (N2 played out to T1 27,045).
# Levels from Hyperliquid 1h/4h/1d candles and 1h VWAPs; day leans from the seasonal calendar (season.py).
# 1% of account equity per idea; units = risk / |entry - stop|.
import json, sys, time
OUT = sys.argv[1]; CODE = open(__file__).read()
EQUITY = 6472    # Hyperliquid unified account value on Dec 17 (spot USDC already holds the perp margin)
RISK = round(EQUITY * 0.01)
def idea(id_, mkt, side, setup, trigger, entry, stop, t1, t2, days, status, kill, unit):
    rk = abs(entry - stop)
    return {"id": id_, "market": mkt, "side": side, "setup": setup, "trigger": trigger, "entry": entry, "stop": stop, "t1": t1, "t2": t2,
            "rr_t1": round(abs(t1 - entry) / rk, 1), "rr_t2": round(abs(t2 - entry) / rk, 1), "size_btc": round(RISK / rk, 3), "unit": unit,
            "risk_usd": RISK, "best_days": days, "status": status, "kill": kill}
trades = [
    {"id": "M1", "market": "BTC", "side": "Manage", "setup": "Open short 2.105 BTC at 44,113 avg, isolated 31x, liquidation 48,531, about -$4.1k open",
     "trigger": "Added to on the way up (44,344, 44,568, 46,004) with no stop, against the cover-by-Dec-17 plan. Cut to about 0.19 BTC and put a reduce-only stop at 46,750 (about $130 more at risk), or at least stop the full size at 46,750 (about $1.4k more).",
     "entry": 44113, "stop": 46750, "t1": 42500, "t2": 40900, "rr_t1": 0.6, "rr_t2": 1.2, "size_btc": 0.19, "unit": "BTC", "risk_usd": 130,
     "best_days": "Now, before the Dec 17 close", "status": "No stop on the open short", "kill": "Liquidation 48,531 at current size"},
    idea("L1", "BTC", "Long", "Reclaim of the crash-low VWAP", "4h close above 46.5k (over today's 46,474 high and the 46.0k VWAP from the Dec 5 low), long the retest",
         46600, 45400, 48700, 50300, "Dec 18-22 (Dec 20 up 5 of 5 bear years)", "Wait for trigger", "4h close back under 45.4k", "BTC"),
    idea("L2", "BTC", "Long", "Pullback to the breakout level", "Dip to 45.0k-45.2k (weekly VWAP 45.07k, the level broken on Dec 17) that holds on the 1h",
         45200, 44300, 46500, 48700, "Dec 18-20", "Wait for trigger", "1h close under 44.9k", "BTC"),
    idea("S1", "BTC", "Short", "Fade the Dec 13 high", "Rally into 48.2k-48.7k (Dec 13 high, Fib 0.705) that rejects on the 1h",
         48500, 49600, 46100, 45100, "Dec 23-31 (weeks score -5 and +1)", "Wait for trigger", "4h close above 49.6k", "BTC"),
    idea("N1", "XYZ100", "Long", "Retest of the broken Dec 9 high", "Pullback to 27,045-27,100 (Dec 9 high, now support) that holds on the 1h",
         27080, 26880, 27700, 28400, "Dec 18-23 (Nasdaq Dec 21 up 20 of 28 years)", "Wait for trigger", "1h close under 26,990", "XYZ100"),
    idea("N2", "XYZ100", "Long", "Breakout over the Dec 3 high", "4h close above 27,776 (Dec 3 high), long the retest",
         27800, 27550, 28400, 28700, "Dec 21-23", "Wait for trigger", "4h close back under 27,550", "XYZ100"),
]
days = [
    ("2026-12-17", "", "Bear years -1.9% but BTC broke out instead: reclaimed the 45.0k weekly VWAP and tagged 46,474. Nasdaq broke 26,700 and ran to 27,372 (N2 hit T1)",
     "Cover the short by the close (plan phase 1). No new shorts into the long window."),
    ("2026-12-18", "Quad witching (options and futures expiry)", "BTC mixed; Nasdaq lean up (18 of 29)", "Long window opens. Half size into the expiry; L2 on a dip to 45.0k, N1 on a dip to 27.05k."),
    ("2026-12-19", "", "BTC lean up (bear years +0.5%)", "L1 on a 4h close over 46.5k. Trail stops under 4h higher lows."),
    ("2026-12-20", "", "BTC strong up: 9 of 12 years, 5 of 5 bear years (+2.8%)", "Hold longs toward 48.7k."),
    ("2026-12-21", "", "BTC weak (4 of 12 up); Nasdaq strong up (20 of 28)", "Take a third off BTC longs near 48k. Nasdaq N1/N2 favored."),
    ("2026-12-22", "", "BTC bear years +3.6% (4 of 5); Nasdaq lean up", "Last BTC long day; be flat or small after. Watch S1 at 48.2k-48.7k."),
    ("2026-12-23", "PCE 7:30 am CT", "BTC weak week starts (Dec 21-27 scores -5); Nasdaq lean up", "No full size into PCE. S1 on a rejected rally only."),
    ("2026-12-24", "Half-day session (noon CT close)", "Mixed", "Flat into Christmas."),
]
plan = [{"date": d, "event_ct": e, "ta_focus": f, "action": a} for d, e, f, a in days]
road = [
    {"phase": "1", "start": "2026-12-16", "end": "2026-12-17", "dates": "Dec 16 - Dec 17", "calendar": "Bear years fell both days, but BTC broke out instead: 42.5k low on Dec 16, 46.5k on Dec 17", "bias": "Cover",
     "plan": "No new shorts; cover by the Dec 17 close. The calendar said wait for a low; price made it a day early."},
    {"phase": "2", "start": "2026-12-18", "end": "2026-12-22", "dates": "Dec 18 - Dec 22", "calendar": "Quad witching Dec 18; BTC Dec 20 up 5 of 5 bear years; Nasdaq Dec 21 up 20 of 28", "bias": "Long",
     "plan": "Longs on a trigger only: L1 (4h close over 46.5k), L2 (dip to 45.0k holds), N1 or N2. BTC targets 48.7k then 50.3k (realized price); Nasdaq 27.7k then 28.4k."},
    {"phase": "3", "start": "2026-12-23", "end": "2026-12-31", "dates": "Dec 23 - Dec 31", "calendar": "BTC weeks score -5 and +1; Dec 25, 27, 29, 31 lean down; PCE Dec 23", "bias": "Flat / short",
     "plan": "Flat, or S1 on a rejected rally into 48.2k-48.7k. Shorts at 50.3k-51.1k (realized price, FOMC high, EMA 20) if it gets there. Year-end close Dec 31."},
    {"phase": "4", "start": "2027-01-01", "end": "2027-01-07", "dates": "Jan 1 - Jan 7", "calendar": "Best early-January window: median +4.2%, 9 of 12 up, 4 of 5 bear years", "bias": "Long",
     "plan": "Long a pullback that holds; out by Jan 7. Jobs report Jan 8."},
    {"phase": "5", "start": "2027-01-08", "end": "2027-01-31", "dates": "Jan 8 - Jan 31", "calendar": "Jan 15-21 median -2.4%, Jan 22-31 bear years -3.4%; CPI Jan 13, FOMC Jan 27, PCE Jan 28", "bias": "Flat / short",
     "plan": "No calendar longs. Shorts only on failed bounces; half size around CPI and FOMC."},
    {"phase": "6", "start": "2027-02-01", "end": "2027-02-14", "dates": "Feb 1 - Feb 14", "calendar": "Feb 1-7 median +3.0% (8 of 12); Feb 8-14 +5.9% (9 of 12, 4 of 5 bear years); 2025/26 low was Feb 5", "bias": "Long",
     "plan": "Best long window in the extended calendar. Buy a higher low around Feb 3-5 (bear years weak Feb 3-4), hold into Feb 14 (11 of 12 up). Half size into jobs Feb 5 and CPI Feb 11."},
    {"phase": "7", "start": "2027-02-15", "end": "2027-02-28", "dates": "Feb 15 - Feb 28", "calendar": "Feb 15-21 bear years -2.6%; Feb 22-28 median -1.5% (4 of 12); Feb 24 down in 5 of 5 bear years; PCE Feb 25", "bias": "Flat / short",
     "plan": "Take profit by Feb 15-20. Shorts on failed bounces Feb 22-26; flat into the Feb 28 monthly close."},
]
review = [
    {"id": "L1 (Dec 16)", "result": "Missed", "note": "Price never pulled back to 43.0k-43.3k after the 42,489 low; it went straight up."},
    {"id": "L2 (Dec 16)", "result": "Not triggered", "note": "No sweep of the 40.8k crash low."},
    {"id": "S1 (Dec 16)", "result": "In zone, wrong window", "note": "Price reached the 45.0k-46.1k band on Dec 17, inside the long window, so it was not a plan short."},
    {"id": "N1 (Dec 16)", "result": "Missed", "note": "The low after the plan was 26,166; the 26,000-26,100 dip never came."},
    {"id": "N2 (Dec 16)", "result": "Played out", "note": "4h close 26,751 over 26,700, retest held at 26,624, T1 27,045 hit; high 27,372 so far. About +1.4R at T1."},
    {"id": "N3 (Dec 16)", "result": "Invalidated", "note": "4h close above 26,800 killed the range-top short."},
    {"id": "M1 (Dec 16)", "result": "Worse", "note": "Short grew from 1.47 to 2.105 BTC with no stop; about -$4.1k open, liquidation 48,531."},
]
asof = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())
meta = [{"label": "plan.py", "value": CODE, "type": "code", "lang": "python"},
        {"label": "Inputs", "value": f"Hyperliquid Dec 17: BTC mark 46,065, Dec 16 low 42,489, Dec 17 high 46,474, crash low 40,806, VWAPs week 45,070 / from Dec 5 46,036; XYZ100 mark 27,321, Dec 17 high 27,372, Dec 9 high 27,045, VWAPs week 26,280. Seasonal leans from season.py. Account ${EQUITY:,} at {asof}"},
        {"label": "Sizing", "value": f"1% of ${EQUITY:,} = ${RISK} at risk per idea; units = risk / |entry - stop|. M1 sizes the open short to about 2% risk. New ideas need free margin: withdrawable is $0 while the short is open."},
        {"label": "Dec 16 plan review", "value": " | ".join(f"{r['id']}: {r['result']} - {r['note']}" for r in review)},
        {"label": "Significance", "value": "No single BTC date survives a multiple-comparison test; windows of a week are steadier than single days. Use the calendar to time setups at levels, not as a signal on its own."}]
for n, rows in (("week_trades", trades), ("week_ahead", plan), ("roadmap", road)):
    json.dump({"rows": rows, "meta": meta}, open(f"{OUT}/{n}.json", "w"))
for t in trades: print(t["id"], t["entry"], t["stop"], t["t1"], t["t2"], t["rr_t1"], t["rr_t2"], t["size_btc"], t["risk_usd"])
