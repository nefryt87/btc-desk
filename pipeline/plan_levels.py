# plan_levels.py - trade playbook and spot accumulation plan from the refreshed levels (Dec 16, 2026, after the Dec 4-5 crash).
# Replaces the Nov 28 playbook in plan_data.py, whose November swing levels no longer apply.
import json, sys
OUT = sys.argv[1]; CODE = open(__file__).read()
L = lambda n: json.load(open(f"{OUT}/{n}.json"))["rows"]
lv = {r["level"]: r["price"] for r in L("levels")}; by = {r["slug"]: r for r in L("levels") if r.get("slug")}
def dump(name, rows, inputs):
    json.dump({"rows": rows, "meta": [{"label": "plan_levels.py", "value": CODE, "type": "code", "lang": "python"}, {"label": "Inputs", "value": inputs}]}, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
r = lambda x: int(round(x / 100.0) * 100)
crash, d16, avl = (by[s]["price"] for s in ("crash_low", "range_low", "avwap_low")); crash_nm = by["crash_low"]["level"]
h13, fomc, real = lv["Dec 13 high"], lv["Dec 9 FOMC high"], lv["Realized price (MVRV 1)"]
f786, f705, mv75 = lv["Fib 0.786 of 15.8k-125k"], lv["Fib 0.705 of 15.8k-125k"], [v for k, v in lv.items() if "x 0.75" in k][0]
trend, w200n = lv["Drawdown-trend bottom"], lv["200-week SMA"]
k = lambda x: f"${x/1000:.1f}k"
pb = [
    {"id": "A1", "if": f"Price sweeps the {k(d16)}-{k(crash)} lows and a 4h candle closes back above {k(d16)}", "then": "Long the reclaim (bounce trade)",
     "entry": r(d16 + 300), "stop": r(crash - 400), "t1": r(avl), "t2": r(h13), "when": "Best Dec 18-22, Jan 1-7 or Feb 1-14", "kill": f"4h close back under {k(crash)}"},
    {"id": "A2", "if": f"A daily close above {k(avl)} (VWAP from the crash low) and the retest holds", "then": "Long the reclaim of the crash-low VWAP", "entry": r(avl + 200), "stop": r(avl * 0.97),
     "t1": r(h13), "t2": r(real), "when": "Dec 18-22, Jan 1-7 or Feb 1-14", "kill": f"Daily close back under {k(avl * 0.97)}"},
    {"id": "B1", "if": f"A 4h close below {k(crash)} ({crash_nm}) on rising open interest", "then": "Short the retest (breakdown)", "entry": r(crash - 200), "stop": r(crash * 1.03),
     "t1": r(mv75), "t2": r(trend), "when": "Dec 23-31, Jan 15-31 or Feb 15-28 lean weak", "kill": f"4h close back above {k(crash * 1.03)}"},
    {"id": "B2", "if": f"A rally fails at {k(real)}-{k(fomc)} (realized price, FOMC high, daily EMA 20) with a lower high", "then": "Short the rejection", "entry": r(real), "stop": r(fomc + 1200),
     "t1": r(f705), "t2": r(avl), "when": "Mid-January (Jan 15-31) or late February fade windows", "kill": f"Daily close above {k(fomc + 1200)}"},
    {"id": "C1", "if": f"Capitulation: wick into {k(mv75)}-{k(f786)} (MVRV 0.75, Fib 0.786) then a 4h reclaim", "then": "Long the capitulation, scale in thirds",
     "entry": r(f786 + 800), "stop": r(mv75 - 1500), "t1": r(crash + 2500), "t2": r(avl), "when": "Any time; this is the zone where the shallowest past bear ended", "kill": f"Weekly close under {k(mv75)}"},
    {"id": "C2", "if": f"Price reclaims realized price ({k(real)}) after trading below it since Dec 4", "then": "Long the MVRV reclaim", "entry": r(real + 300), "stop": r(real * 0.96),
     "t1": r(lv["Fib 0.618 of 15.8k-125k"]), "t2": r(lv["Dec 3 breakdown open"]), "when": "Historically marks the end of the capitulation phase", "kill": "Daily close back below realized price"},
]
for p in pb:
    risk = abs(p["entry"] - p["stop"]); p["rr_t1"] = round(abs(p["t1"] - p["entry"]) / risk, 1); p["rr_t2"] = round(abs(p["t2"] - p["entry"]) / risk, 1)
    p["side"] = "Short" if p["id"].startswith("B") else "Long"
dump("playbook", pb, "levels dataset (rounded to $100); rules in plan_levels.py")
plan = [
    {"tranche": 1, "share_pct": 25, "zone": f"{k(crash)}-{k(real)}", "low": r(crash), "high": r(real), "condition": "Weekly buys while price is below realized price (true since Dec 4)",
     "why": "Weekly buying below realized price averaged close to the final bottom in past bears"},
    {"tranche": 2, "share_pct": 30, "zone": f"{k(mv75)}-{k(f786)}", "low": r(mv75), "high": r(f786 + 1000), "condition": "Ladder in on a break of the crash low; heaviest at the low end",
     "why": "MVRV 0.75 and Fib 0.786: where the shallowest past bear ended"},
    {"tranche": 3, "share_pct": 15, "zone": f"{k(trend - 2000)}-{k(trend + 2000)}", "low": r(trend - 2000), "high": r(trend + 2000), "condition": "Only if the drawdown trend plays out",
     "why": "Peak drawdowns have shrunk about 4 points a cycle: -72.8% projects about $34k"},
    {"tranche": 4, "share_pct": 10, "zone": "Below $30k", "low": 26000, "high": 30000, "condition": "Reserve for a full capitulation only", "why": "A repeat of the 2022 drawdown (-76.7%) and MVRV near 0.56-0.69"},
    {"tranche": 5, "share_pct": 20, "zone": f"Weekly close back above {k(w200n)}", "low": r(w200n), "high": r(w200n * 1.08), "condition": "Confirmation buy after the low is in",
     "why": "Reclaiming the 200-week SMA has started every new cycle"},
]
dump("accumulation_plan", plan, "levels dataset; tranche sizes chosen in plan_levels.py")
for p in pb: print(p["id"], p["entry"], p["stop"], p["t1"], p["t2"], p["rr_t1"], p["rr_t2"])
