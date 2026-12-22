# cycle_plan.py - leveraged cycle-position plan: buckets, staged entries, exits, and the leverage-survival study behind them.
# Inputs: CoinMetrics daily PriceUSD + CapMVRVCur; desk datasets (cycles, levels, valuation). Refreshed Dec 16, 2026.
import json, sys
from datetime import date, timedelta
CMF, OUT = sys.argv[1], sys.argv[2]
CODE = open(__file__).read()
D = lambda s: date.fromisoformat(s[:10])
L = lambda n: json.load(open(f"{OUT}/{n}.json"))["rows"]
def dump(name, rows, inputs):
    json.dump({"rows": rows, "meta": [{"label": "cycle_plan.py", "value": CODE, "type": "code", "lang": "python"}, {"label": "Inputs", "value": inputs}]}, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))
cm = json.load(open(CMF))["data"]
P = {D(r["time"]): float(r["PriceUSD"]) for r in cm}; MV = {D(r["time"]): float(r["CapMVRVCur"]) for r in cm if r.get("CapMVRVCur")}
ks = sorted(P)
cyc = {r["cycle"]: r for r in L("cycles")}; lv = {r["level"]: r["price"] for r in L("levels")}
study = []
peaks = {1: date(2013, 12, 4), 2: date(2017, 12, 16), 3: date(2021, 11, 8)}
for c in (1, 2, 3):
    b = D(cyc[c]["bottom_date"]); pk = peaks[c]
    first_mv = next(k for k in ks if pk < k <= b and MV.get(k, 9) < 1)
    back = next(k for k in ks if k > b and MV.get(k, 0) > 1)
    for lab, e in (("First MVRV below 1 (looked like the low)", first_mv), ("Exact bottom close", b), ("MVRV back above 1 after the low", back)):
        seg = [P[k] for k in ks if e <= k <= e + timedelta(730)]
        mae = (min(seg) / P[e] - 1) * 100
        study.append({"bear": f"{pk.year} peak", "entry": lab, "date": e.isoformat(), "price": round(P[e], 2), "worst_drop_2y_pct": round(mae, 1),
                      "max_leverage": None if mae >= -0.5 else round(100 / abs(mae), 1), "return_2y_pct": round((P[e + timedelta(730)] / P[e] - 1) * 100)})
dump("leverage_study", study, "CoinMetrics PriceUSD and CapMVRVCur, daily closes; worst further drop within 730 days of entry; max leverage = 100 / that drop (before maintenance margin)")
liq = lambda px, lev: round(px * (1 - 1 / lev + 0.01) / 100) * 100
r100 = lambda x: int(round(x / 100) * 100)
real = lv["Realized price (MVRV 1)"]; w200 = lv["200-week SMA"]; f786 = lv["Fib 0.786 of 15.8k-125k"]; by = {r["slug"]: r for r in L("levels") if r.get("slug")}; crash = by["crash_low"]["price"]; avl = by["avwap_low"]["price"]; crash_day = by["crash_low"]["level"].replace(" crash low", "")
entries = [
    {"id": "L1", "share_of_booster": "1/3", "trigger": f"Capitulation wick into the zone, then a 4h close back above its low (the {crash_day} wick to ${crash/1000:.1f}k reclaimed: this one is live on a higher low)", "zone_low": r100(f786), "zone_high": r100(avl), "leverage": 2, "liq_est": liq(43000, 2), "kind": "zone"},
    {"id": "L2", "share_of_booster": "1/3", "trigger": "MVRV back above 1: a daily close back above realized price after trading below it (MVRV went under 1 on Dec 4)", "zone_low": r100(real), "zone_high": r100(real * 1.06), "leverage": 2, "liq_est": liq(real * 1.03, 2), "kind": "mvrv"},
    {"id": "L3", "share_of_booster": "1/3", "trigger": "Weekly close above the 200-week SMA", "zone_low": r100(w200), "zone_high": r100(w200 * 1.03), "leverage": 2, "liq_est": liq(w200 * 1.015, 2), "kind": "sma200w"},
    {"id": "L3b", "share_of_booster": "Fallback", "trigger": f"If CYCLE-2 never fires: daily close above the Dec 3 breakdown open (${lv['Dec 3 breakdown open']/1000:.1f}k)", "zone_low": r100(lv["Dec 3 breakdown open"]), "zone_high": r100(lv["Dec 3 breakdown open"] * 1.03), "leverage": 2, "liq_est": liq(lv["Dec 3 breakdown open"] * 1.015, 2), "kind": "zone"},
]
dump("plan_entries", entries, "levels dataset (realized price, 200-week SMA, Fib 0.786, crash low and its anchored VWAP); liquidation estimate = entry x (1 - 1/leverage + 1%). Leverage capped at 2x so liquidation sits about 40-50% under entry.")
buckets = [
    {"bucket": "Spot core", "share_pct": 50, "role": "The accumulation plan: bought in tranches, never liquidated"},
    {"bucket": "Leveraged booster", "share_pct": 35, "role": "Hyperliquid BTC perp, isolated, 2x on this bucket only, built in CYCLE-1 to CYCLE-3, every entry with a hard stop"},
    {"bucket": "Reserve USDC", "share_pct": 15, "role": "Margin top-ups on dips only, never extra size"},
]
dump("plan_buckets", buckets, "allocation chosen in cycle_plan.py")
shrink = cyc[3]["runup_shrink_factor"]; nxt_mult = cyc[3]["runup_multiple"] / shrink
p2p = round(sum(cyc[c]["days_bottom_to_next_peak"] for c in (1, 2, 3)) / 3)
exits = [
    {"item": "Projected run-up from this bottom", "value": f"{nxt_mult:.1f}x", "basis": f"last run-up {cyc[3]['runup_multiple']}x shrank {shrink}x from the one before"},
    {"item": "Projected top if the low is $40k", "value": f"${40000 * nxt_mult / 1000:.0f}k", "basis": "bottom x projected run-up"},
    {"item": "Projected top if the low is $34k", "value": f"${34000 * nxt_mult / 1000:.0f}k", "basis": "bottom x projected run-up (drawdown-trend bottom)"},
    {"item": "Projected top date (low in Dec 2026)", "value": (date(2026, 12, 15) + timedelta(p2p)).strftime("%b %Y"), "basis": f"average {p2p} days from bottom to next peak"},
    {"item": "Step 1: cut booster to 1x", "value": "New ATH above $125k", "basis": "take leverage off once the old top is cleared"},
    {"item": "Step 2: sell 20% of booster", "value": "Each further +25%", "basis": "scale out into strength"},
    {"item": "Step 3: close the booster", "value": "MVRV above 2.3", "basis": "MVRV at the last four peaks: 4.72, 4.43, 2.85, 2.29"},
]
dump("plan_exits", exits, "cycles dataset; MVRV at past peaks from CoinMetrics")
print(entries); print(exits)
