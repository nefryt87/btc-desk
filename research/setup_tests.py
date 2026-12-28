# turns nas_retest.json into the table the site shows (pipeline/static/setup_tests.json)
import json, os
H = os.path.dirname(os.path.abspath(__file__)); J = json.load(open(H + "/nas_retest.json"))
N = {"SNAP": "Nasdaq Snapback", "DOWN3": "Three down days", "MONTH": "Turn of the month", "WEAK": "Weak close", "TREND": "100-day breakout"}
rows = [{"name": N[k], "keep": b["ok"], "n": b["L"]["n"], "r": round(b["L"]["avgR"], 2), "win": round(b["L"]["win"]), "streak": b["L"]["streak"], "dd": round(b["L"]["dd"], 1), "lose": sum(v < 0 for v in b["years"].values()), "years": [[int(y), round(v, 1)] for y, v in sorted(b["years"].items())]} for k, b in J["base"].items()]
json.dump({"rows": rows, "meta": [{"label": "Source", "value": "research/nas_retest.js, Dec 28, 2026"}]}, open(H + "/../pipeline/static/setup_tests.json", "w"), separators=(",", ":"))
for r in rows: print({k: v for k, v in r.items() if k != "years"})
