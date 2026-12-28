# plan_levels.py - spot accumulation plan from the refreshed levels (Dec 16, 2026, after the Dec 4-5 crash).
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
