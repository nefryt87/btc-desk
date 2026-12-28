# nas_daily.py: the last 620 finished Nasdaq-100 sessions for the live engine. usage: python3 nas_daily.py <ndx_ohlc.csv> <out_dir>
import csv, json, sys
r = [x for x in csv.reader(open(sys.argv[1])) if x[0][:1].isdigit()][-620:]
assert len(r) > 400
json.dump({"rows": [dict(d=x[0], **{k: float(v) for k, v in zip("ohlc", x[1:5])}) for x in r]}, open(sys.argv[2] + "/nas_daily.json", "w"), separators=(",", ":"))
print("nas_daily to", r[-1][0])
import os
v = os.path.join(os.path.dirname(sys.argv[1]) or ".", "vix.json")
if os.path.exists(v): json.dump({"rows": json.load(open(v))[-1:]}, open(sys.argv[2] + "/nas_vix.json", "w")); print("vix", json.load(open(v))[-1])
