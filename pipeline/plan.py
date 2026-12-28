# plan.py: the one trade plan (agreed Dec 10, 2026; reviewed Dec 22). Writes the rules the site and the morning report follow,
# the roadmap, the day-by-day view and the log of what was updated or retired.
# Only rules live here. Entries, stops, sizes, VWAPs and ATRs are worked out live by public/js/plan-engine.js, so they can't go stale.
# usage: python3 plan.py <data_dir>   (reads seasonal_v2, nas_days, confluence_days and events from the same folder)
import json, sys, re
from datetime import date, timedelta
OUT = sys.argv[1]
L = lambda n: json.load(open(f"{OUT}/{n}.json"))["rows"]
def dump(n, rows, note):
    json.dump({"rows": rows, "meta": [{"label": "Source", "value": note}]}, open(f"{OUT}/{n}.json", "w"), ensure_ascii=False, separators=(",", ":"))
DOC = "BTC + Nasdaq plan review, Dec 10 - Jan 31"

# All times are Central (UTC-6 for the whole window)
T = lambda s: s + ":00-06:00"
rules = {
    "version": "2026-12-22", "source": DOC,
    "limits": {"max_leverage": 3, "max_open": 2, "day_loss_pct": 2, "week_loss_pct": 4, "plan_floor": 7605, "event_minutes": 60},
    "phases": [
        {"name": "Mostly flat", "start": "2026-12-10", "end": "2026-12-27", "call": "Mostly flat until Dec 28."},
        {"name": "Nasdaq entry", "start": "2026-12-28", "end": "2026-12-31", "call": "Wait for a Nasdaq dip to start the January long."},
        {"name": "January longs", "start": "2027-01-01", "end": "2027-01-07", "call": "Hold the January longs if you have them."},
        {"name": "Hold Nasdaq", "start": "2027-01-08", "end": "2027-01-31", "call": "Hold Nasdaq to Jan 29. BTC shorts only on the rule below."},
    ],
    "trades": [
        {"id": "NAS-JAN", "name": "Nasdaq January long", "market": "XYZ100", "unit": "units", "side": "Long", "core": True, "rule": "dip", "risk_pct": 1.0,
         "start": T("2026-12-28T00:00"), "end": T("2027-01-29T15:00"), "start_label": "Dec 28", "window": "Dec 28 – Jan 29", "kill_below": 25800, "tp_r": None,
         "exit": "Hold to the Jan 29 close. No adds, no move to breakeven.", "kill": "Daily close under $25,800",
         "why": "Years that started below the 200-day average, like this one: up 10 of 11 from Dec 28 to Jan 29, average +6.3%. In other years there was no edge. Watch: Nasdaq already ran hard before Christmas, and that has weakened January in other years."},
        {"id": "BTC-JAN", "name": "BTC New Year long", "market": "BTC", "unit": "BTC", "side": "Long", "core": True, "rule": "timed", "risk_pct": 1.0,
         "start": T("2026-12-31T18:00"), "end": T("2027-01-07T18:00"), "start_label": "Dec 31, 6 pm CT", "entry_at": T("2026-12-31T18:00"), "entry_label": "Dec 31, 6 pm CT",
         "window": "Dec 31, 6 pm – Jan 7", "tp_r": None, "exit": "Close by Jan 7, 6 pm CT.", "kill": "Daily close back under the weekly VWAP",
         "why": "Jan 1–7 rose in 9 of 12 years, median +4.2%. A small sample, so treat it as a tilt."},
        {"id": "BTC-SWEEP", "name": "BTC sweep and reclaim", "market": "BTC", "unit": "BTC", "side": "Long", "core": False, "rule": "sweep", "risk_pct": 1.0, "min_stop_pct": 1.5,
         "start": T("2026-12-10T00:00"), "end": T("2026-12-28T00:00"), "start_label": "Dec 10", "window": "Now – Dec 27", "tp_r": [1.5, 3],
         "exit": "A third off at 1.5R, the rest at 3R.", "kill": "Two stop-outs in this phase means no more until Dec 28",
         "why": "The only short-term BTC entry that came out slightly positive in testing (+0.12R a trade)."},
        {"id": "BTC-FADE", "name": "BTC failed-bounce short", "market": "BTC", "unit": "BTC", "side": "Short", "core": False, "rule": "fade", "risk_pct": 0.5, "min_stop_pct": 1.5,
         "start": T("2027-01-08T00:00"), "end": T("2027-02-01T00:00"), "start_label": "Jan 8", "window": "Jan 8 – Jan 31", "tp_r": [1.5, 3],
         "exit": "A third off at 1.5R, the rest at 3R.", "kill": "A weekly close above realized price ends BTC shorts",
         "why": "Late January has leaned weak in bear years. Unproven: tested on 2018-2026, this rule broke even over 547 trades. Its Jan 8-31 trades averaged +0.34R, but there were only 32 and the likely range includes a loss. Half risk at most, and skipping it is fine."},
    ],
    "events": [{"label": a, "at": T(b)} for a, b in (("PCE and GDP", "2026-12-23T07:30"), ("the jobs report", "2027-01-08T07:30"), ("CPI", "2027-01-13T07:30"),
               ("the Fed decision", "2027-01-27T13:00"), ("PCE and Q4 GDP", "2027-01-28T07:30"))],
    "nasdaq_closed": [{"label": "the Christmas break", "from": T("2026-12-24T12:00"), "to": T("2026-12-27T00:00")},
                      {"label": "New Year's Day", "from": T("2027-01-01T00:00"), "to": T("2027-01-02T00:00")},
                      {"label": "MLK Day", "from": T("2027-01-18T00:00"), "to": T("2027-01-19T00:00")}],
}
dump("plan_rules", [rules], f"{DOC}. Rules only; prices are computed live.")

road = [
    {"phase": "1", "start": "2026-12-10", "end": "2026-12-27", "dates": "Now – Dec 27", "bias": "Mostly flat", "calendar": "BTC week of Dec 21–27 scores −5. PCE Dec 23, Christmas Dec 25",
     "plan": "Only BTC-SWEEP, if it triggers. No BTC shorts and no short-term Nasdaq trades: both lost money in testing."},
    {"phase": "2", "start": "2026-12-28", "end": "2026-12-31", "dates": "Dec 28 – 31", "bias": "Long Nasdaq", "calendar": "Nasdaq often dips here: Dec 30 up 11 of 30 years, Dec 31 up 13 of 29",
     "plan": "NAS-JAN: buy a down day or a pullback to the weekly VWAP. BTC stays flat until Dec 31, 6 pm CT."},
    {"phase": "3", "start": "2027-01-01", "end": "2027-01-07", "dates": "Jan 1 – 7", "bias": "Long both", "calendar": "BTC up 9 of 12 years, median +4.2%. Jobs report Jan 8",
     "plan": "BTC-JAN if price was above the weekly VWAP at the entry time. Out by Jan 7, 6 pm CT. Keep holding NAS-JAN."},
    {"phase": "4", "start": "2027-01-08", "end": "2027-01-31", "dates": "Jan 8 – 31", "bias": "Hold Nasdaq", "calendar": "BTC Jan 15–21 median −2.4%; Jan 22–31 −3.4% in bear years. CPI Jan 13, Fed Jan 27, PCE Jan 28",
     "plan": "Hold NAS-JAN to the Jan 29 close. BTC-FADE only on its rule, at half risk."},
    {"phase": "5", "start": "2027-02-01", "end": "2027-02-14", "dates": "Feb 1 – 14", "bias": "Not planned yet", "calendar": "BTC Feb 1–7 median +3.0%, Feb 8–14 +5.9% (9 of 12 years)",
     "plan": "An idea, not a plan trade: a BTC long from a higher low around Feb 3–5. It needs a backtest first. Review due by Jan 31."},
]
dump("roadmap", road, DOC)

# day by day: built from the seasonal calendar and the rules, so it moves forward by itself
sv = {r["key"]: r for r in L("seasonal_v2")}; nd = {r["date"]: r for r in L("nas_days") if r["open"]}; ev = {r["date"]: r["event"] for r in L("events")}
shut = {"2026-12-24": "No Nasdaq entries after noon CT.", "2026-12-25": "No Nasdaq entries.", "2026-12-26": "No Nasdaq entries.", "2027-01-01": "No Nasdaq entries.", "2027-01-18": "No Nasdaq entries."}
special = {"2026-12-31": "At 6 pm CT: BTC-JAN long, only if price is above the weekly VWAP.", "2027-01-07": "Close BTC-JAN by 6 pm CT.", "2027-01-29": "Close NAS-JAN at the 3 pm CT close."}
def todo(d):
    s = d.isoformat(); wk = d.weekday() >= 5; out = []
    if s in special: out.append(special[s])
    m = re.search(r"(7:30 am|1:00 pm) CT", ev.get(s, ""))
    if m and "minutes" not in ev[s]: out.append("No new entries from " + ("6:30 to 8:30 am" if m.group(1) == "7:30 am" else "noon to 2 pm") + " CT.")
    if s in shut: out.append(shut[s])
    elif wk and s >= "2026-12-28": out.append("No Nasdaq entries on weekends.")
    if s <= "2026-12-27": out.append("Flat unless BTC-SWEEP triggers.")
    elif s <= "2026-12-31" and not wk: out.append("NAS-JAN: buy after a day closes down, or on a pullback to the weekly VWAP.")
    elif s > "2027-01-07" and s != "2027-01-29": out.append("Hold NAS-JAN if you have it. BTC-FADE only on its rule.")
    elif s <= "2027-01-07" and s != "2027-01-07": out.append("Hold open plan longs.")
    return " ".join(out)
days, d = [], date(2026, 12, 21)
while d <= date(2027, 1, 31):
    s = d.isoformat(); b, n = sv.get("BTC|" + s), nd.get(s); f = []
    if b: f.append(f"BTC up {b['all_up']} of {b['all_n']} years ({b['all_median']:+.1f}%)")
    if n: f.append(f"Nasdaq up {n['up']} of {n['years']} ({n['median']:+.1f}%)")
    days.append({"date": s, "event_ct": ev.get(s, ""), "ta_focus": "; ".join(f), "action": todo(d)}); d += timedelta(1)
dump("week_ahead", days, "Seasonal calendar (season.py), events.py and the plan rules")

review = [
    # item, was, verdict, now
    ("Dec 20 site plan: BTC shorts S1–S3", "Short BTC bounces Dec 21–31", "Retired", "BTC shorts in this window lost money in the backtest"),
    ("Nasdaq N1 and N2 short-term longs", "Entries off 1h and 4h candles", "Retired", "Short-term Nasdaq triggers were coin flips or worse, and N2's 0.8% stop broke the stop rule"),
    ("BTC L1 year-end flush long", "Fixed zone, $43,800–44,600", "Replaced", "BTC-SWEEP uses the live 7-day low instead of a fixed zone"),
    ("Position size", "$83 risk, from an $8,266 account", "Now live", "1% of your equity at that moment"),
    ("BTC-JAN stop distance", "About $4,000 (daily ATR on Dec 10)", "Now live", "Daily ATR has since dropped to about $2,300, so size is larger for the same risk"),
    ("Nasdaq January long: the reason", "A January edge in every year (+2–3%)", "Updated", "Tested again on Dec 23: it only stands out in years that start below the 200-day average, like this one"),
    ("Options expiry as a bearish signal", "Assumed bearish for two days after", "Not supported", "BTC tends to be weak before the expiry. Two days after a December one it was lower in only 2 of 8 years"),
    ("January highs already in?", "Not checked", "Updated", "BTC: a coin flip. Nasdaq: history says probably not. See Season against reality"),
    ("Nasdaq stop distance", "About 830 points (daily ATR on Dec 10)", "Now live", "Under the 10-session low and at least one daily ATR"),
    ("BTC short kill level", "Realized price of $52,800 (Dec 2)", "Now live", "Follows realized price each day, about $49,700 now"),
    ("Nasdaq kill level", "Daily close under $25,800", "Kept", "Still valid: it sits above the $25,534 December low"),
    ("Loss limits: 2% a day, 4% a week", "Fixed dollar amounts", "Now live", "Share of current equity, counted from your fills after fees"),
    ("Account floor", "$7,605", "Kept", "Deposits and a withdrawal since Dec 10 roughly cancel out"),
    ("Leverage limit", "3x, not checked anywhere", "Now live", "Checked against your open positions every minute"),
    ("CoinGlass liquidation levels", "Dec 1 snapshot at $57–62k", "Stale", "Hidden and unused until you paste a fresh one"),
    ("Balanced price", "CoinGlass, Dec 9", "Stale", "Moves slowly. Reference only, no trade uses it"),
    ("November ETF outflow note", "Typed in by hand", "Removed", "No free live source"),
    ("Cycle plan and accumulation zones", "Rebuilt daily from on-chain data", "Current", "Separate long-term plan. Entries renamed CYCLE-1 to CYCLE-3"),
    ("Seasonal calendars", "Rebuilt daily", "Current", "A tilt only: no single day passes a significance test"),
    ("February BTC long", "Listed as a plan phase", "Needs work", "Never backtested. Marked as an idea until it is"),
]
dump("plan_review", [{"item": a, "was": b, "verdict": c, "now": e} for a, b, c, e in review], "Reviewed Dec 22, 2026 against the Dec 10 backtest and live data")
print("plan", rules["version"], len(rules["trades"]), "trades,", len(days), "days,", len(review), "review rows")
