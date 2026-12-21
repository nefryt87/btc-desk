# plan.py: plan refresh on Dec 20, 2026 (8:45 pm CT). BTC 45,916 after Sunday's failed push to 47,405 (lower high under
# Friday's 47,468) and a drop to 45,681; XYZ100 27,859, holding near its 27,949 high into the holiday week.
# Levels from Hyperliquid 1h/4h/1d candles and 1h VWAPs; day leans from the seasonal calendar (season.py).
# 1% of account equity per idea; units = risk / |entry - stop|.
import json, sys, time
OUT = sys.argv[1]; CODE = open(__file__).read()
EQUITY = 11167   # Hyperliquid unified account value on Dec 20, flat
RISK = round(EQUITY * 0.01)
def idea(id_, mkt, side, setup, trigger, entry, stop, t1, t2, days, status, kill, unit):
    rk = abs(entry - stop)
    return {"id": id_, "market": mkt, "side": side, "setup": setup, "trigger": trigger, "entry": entry, "stop": stop, "t1": t1, "t2": t2,
            "rr_t1": round(abs(t1 - entry) / rk, 1), "rr_t2": round(abs(t2 - entry) / rk, 1), "size_btc": round(RISK / rk, 3), "unit": unit,
            "risk_usd": RISK, "best_days": days, "status": status, "kill": kill}
trades = [
    idea("S1", "BTC", "Short", "Bounce into the VWAP cluster",
         "Rally into 46,250-46,550 (Dec 5 anchored VWAP 46,263, daily VWAP 46.0k, 0.5 of Sunday's drop 46,543) that rejects on the 1h",
         46450, 46950, 45650, 45200, "Dec 21, 23 (PCE), 25 (week scores -5)", "Wait for trigger", "1h close above 46,950 (0.618 of the drop)", "BTC"),
    idea("S2", "BTC", "Short", "Breakdown below Sunday's low",
         "1h close under 45,600 (Sunday low 45,681 and the 0.5 fib 45,636), short the retest from below",
         45550, 46100, 44600, 43900, "Dec 21-23", "Wait for trigger", "1h close back above 46,100", "BTC"),
    idea("S3", "BTC", "Short", "Fade the Dec 13 high",
         "Rally into 47,800-48,700 (0.618 of the Dec 9-16 drop 47,782, Dec 13 high 48,700) that rejects on the 1h",
         48300, 49100, 46500, 45200, "Dec 23-31 (Dec 29 -3, Dec 31 weak)", "Wait for trigger", "4h close above 49,100", "BTC"),
    idea("L1", "BTC", "Long", "Year-end flush, January bounce",
         "Sweep into 43,800-44,600 (Friday's 43,804 low, 0.786 fib 44,588) that reclaims 44,600 on the 4h",
         44400, 43500, 46000, 47800, "Dec 31 - Jan 4 (Jan 1-7 window: 10 of 12 up on Jan 1)", "Wait for trigger", "4h close under 43,500", "BTC"),
    idea("N1", "XYZ100", "Long", "Breakout over the December high",
         "4h close above 27,950 (Dec 19 high 27,949), long the retest",
         27980, 27680, 28400, 28700, "Dec 22-24, Dec 29 - Jan 5 (Santa-rally window)", "Wait for trigger", "4h close back under 27,680", "XYZ100"),
    idea("N2", "XYZ100", "Long", "Pullback to the breakout zone",
         "Dip to 27,430-27,500 (Dec 17 high 27,429, top of the old range) that holds on the 1h",
         27480, 27250, 27950, 28400, "Dec 21-23", "Wait for trigger", "1h close under 27,350", "XYZ100"),
]
days = [
    ("2026-12-21", "", "BTC weak: 4 of 12 up, bear years 1 of 5. Week of Dec 21-27 scores -5", "Short bounces only: S1 on a rejected rally into 46.25k-46.55k, S2 on a 1h close under 45.6k. No longs."),
    ("2026-12-22", "", "BTC bear years +3.6% (3 of 5); mixed overall", "The one up-leaning day: don't chase shorts at the lows. Nasdaq N1 or N2."),
    ("2026-12-23", "PCE 7:30 am CT", "BTC lean down (bear years 1 of 5)", "No full size into PCE. Trade the first 15-min candle's retest; S1 or S3 on a rejected rally."),
    ("2026-12-24", "Half-day session (noon CT close)", "Mixed", "Thin books after noon. Take profit on shorts; flat or small into Christmas."),
    ("2026-12-25", "Christmas; CME BTC futures expiry", "BTC weak: 4 of 12 up, 0 of 5 bear years", "Lowest-liquidity day of the year: no new trades. If you hold a short, keep the stop."),
    ("2026-12-26", "", "BTC lean up (8 of 12, 4 of 5 bear years)", "Bounce day: cover shorts at T1, don't add."),
    ("2026-12-27", "", "BTC weak (bear years -1.3%)", "Shorts on failed bounces into the VWAPs."),
    ("2026-12-28", "", "Mixed (bear years 4 of 5 up)", "Levels only."),
    ("2026-12-29", "", "BTC weakest day of the stretch: 4 of 12 up, -0.9%", "S3 if price reaches 47.8k-48.7k first; otherwise S2 on a breakdown."),
    ("2026-12-30", "FOMC minutes 1:00 pm CT", "Lean down", "Half size around the minutes."),
    ("2026-12-31", "Monthly, quarterly and yearly close", "Bear years 1 of 5 up", "Close shorts by the 6 pm CT close. Watch L1 if price sweeps 43.8k-44.6k."),
    ("2027-01-01", "New Year holiday", "BTC strong: 10 of 12 up (+1.2%)", "Long window opens: L1 on a reclaim, hold into Jan 4-7."),
]
plan = [{"date": d, "event_ct": e, "ta_focus": f, "action": a} for d, e, f, a in days]
road = [
    {"phase": "1", "start": "2026-12-21", "end": "2026-12-27", "dates": "Dec 21 - Dec 27", "calendar": "Week scores -5: Dec 21 and Dec 25 weak, Dec 23 lean down; PCE Dec 23, Christmas Dec 25", "bias": "Short bounces",
     "plan": "Sunday made a lower high (47,405 under 47,468). Short rallies into 46.25k-46.55k (S1) or a 1h close under 45.6k (S2). Targets 45.65k, 45.2k, 44.6k. Flat into Christmas."},
    {"phase": "2", "start": "2026-12-28", "end": "2026-12-31", "dates": "Dec 28 - Dec 31", "calendar": "Dec 29 weakest (-3); FOMC minutes Dec 30; monthly, quarterly and yearly close Dec 31", "bias": "Flat / short",
     "plan": "S3 at 47.8k-48.7k if price rallies there first. Close shorts by the Dec 31 close; watch for a flush into 43.8k-44.6k."},
    {"phase": "3", "start": "2027-01-01", "end": "2027-01-07", "dates": "Jan 1 - Jan 7", "calendar": "Best early-January window: Jan 1 10 of 12 up, Jan 2 9 of 12, Jan 4 8 of 12", "bias": "Long",
     "plan": "L1: long a reclaim of 44.6k after a sweep, or a pullback that holds the VWAPs. Targets 46.0k, then 47.8k. Out by Jan 7; jobs report Jan 8."},
    {"phase": "4", "start": "2027-01-08", "end": "2027-01-31", "dates": "Jan 8 - Jan 31", "calendar": "Jan 8-14 weak; Jan 11-17 scores -10 but holds 7 low-timing days; CPI Jan 13, FOMC Jan 27, PCE Jan 28", "bias": "Flat / short",
     "plan": "Shorts on failed bounces; half size around CPI and FOMC. A sweep-and-reclaim of a major low in Jan 11-17 is the one long to watch."},
    {"phase": "5", "start": "2027-02-01", "end": "2027-02-14", "dates": "Feb 1 - Feb 14", "calendar": "Feb 1-7 median +3.0% (8 of 12); Feb 8-14 +5.9% (9 of 12, 4 of 5 bear years); 2025/26 low was Feb 5", "bias": "Long",
     "plan": "Best long window in the extended calendar. Buy a higher low around Feb 3-5, hold into Feb 14. Half size into jobs Feb 5 and CPI Feb 11."},
    {"phase": "6", "start": "2027-02-15", "end": "2027-02-28", "dates": "Feb 15 - Feb 28", "calendar": "Feb 15-21 bear years -2.6%; Feb 22-28 median -1.5% (4 of 12); PCE Feb 25", "bias": "Flat / short",
     "plan": "Take profit by Feb 15-20. Shorts on failed bounces Feb 22-26; flat into the Feb 28 monthly close."},
]
review = [
    {"id": "M1 (Dec 17)", "result": "Closed", "note": "Cut size, stop added, last 0.643 BTC closed at 44,561 on Dec 18 (-$288 on that piece)."},
    {"id": "L1 (Dec 17)", "result": "Triggered, gave it back", "note": "4h close over 46.5k on Dec 19; peaked at 47,468 (+0.7R), T1 48,700 not reached. Stop 45,400 still not hit."},
    {"id": "L2 (Dec 17)", "result": "Cancelled", "note": "The dip came on Dec 18 but didn't hold: the 1h closed under 44.9k on the way to 43,804."},
    {"id": "S1 (Dec 17)", "result": "Not reached", "note": "The high was 47,468; the 48.2k-48.7k zone carries over as S3."},
    {"id": "N1 (Dec 17)", "result": "Played out", "note": "Dip to 27,080 held on Dec 18; T1 27,700 hit, high 27,949 (+3.1R at T1)."},
    {"id": "N2 (Dec 17)", "result": "Triggered, flat", "note": "4h close over 27,776 on Dec 18; high 27,949, T1 28,400 not reached. Price 27,859."},
]
asof = time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())
meta = [{"label": "plan.py", "value": CODE, "type": "code", "lang": "python"},
        {"label": "Inputs", "value": "Hyperliquid Dec 20 (8:45 pm CT): BTC mark 45,916; Sunday high 47,405, low 45,681; Friday high 47,468, low 43,804; Dec 16 low 42,489; Dec 13 high 48,700. VWAPs: daily 46,025, last week 45,393, month 48,473, from the Dec 5 low 46,263. Fibs: 43,804-47,468 at 0.5 45,636, 0.618 45,203, 0.786 44,588; 51,039-42,489 at 0.618 47,782. XYZ100 27,859; Dec 19 high 27,949; Dec 17 high 27,429; daily VWAP 27,777. Seasonal leans from confluence_days."},
        {"label": "Sizing", "value": f"1% of ${EQUITY:,} = ${RISK} at risk per idea; units = risk / |entry - stop|. Size column is BTC, or XYZ100 units for N1/N2."},
        {"label": "Dec 17 plan review", "value": " | ".join(f"{r['id']}: {r['result']} - {r['note']}" for r in review)},
        {"label": "Significance", "value": "No single BTC date survives a multiple-comparison test; windows of a week are steadier than single days. Use the calendar to time setups at levels, not as a signal on its own."}]
for n, rows in (("week_trades", trades), ("week_ahead", plan), ("roadmap", road)):
    json.dump({"rows": rows, "meta": meta}, open(f"{OUT}/{n}.json", "w"))
for t in trades: print(t["id"], t["entry"], t["stop"], t["t1"], t["t2"], t["rr_t1"], t["rr_t2"], t["size_btc"], t["risk_usd"])
