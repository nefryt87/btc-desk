# seasonal_path.py: the seasonal path, day calendar and season extremes, Nov 28 - Feb 28.
# Same method as season.py: 12 Bitstamp seasons from 2014/15; "bear" seasons are the ones where
# BTC closed below its 200-day SMA on Nov 27. usage: seasonal_path.py <raw_dir> <out_dir>
import json, statistics as st, sys
from datetime import date, timedelta

RAW, OUT = sys.argv[1], sys.argv[2]
CODE = open(__file__).read()
B = {date.fromisoformat(r[0]): r[1:] for r in json.load(open(f"{RAW}/btc_bitstamp_1d.json"))}   # o h l c
C = {d: v[3] for d, v in B.items()}; H = {d: v[1] for d, v in B.items()}; L = {d: v[2] for d, v in B.items()}
S0 = date(2026, 11, 28)                      # this season's first day
END = date(2027, 2, 28)                      # this season's last day
NDAYS = (END - S0).days + 1
YRS = [y for y in range(2014, S0.year) if date(y, 11, 27) in C and date(y + 1, 2, 28) in C]
def sma200(d):
    ks = sorted(k for k in C if k <= d)[-200:]
    return sum(C[k] for k in ks) / len(ks)
BEAR = [y for y in YRS if C[date(y, 11, 27)] < sma200(date(y, 11, 27))]
pct = lambda a, b: (b / a - 1) * 100
lab = lambda y: f"{y}/{(y + 1) % 100:02d}"
def meta(extra=()):
    return [{"label": "seasonal_path.py", "value": CODE, "type": "code", "lang": "python"},
            {"label": "Input", "value": "Bitstamp BTC/USD daily OHLC (UTC), Bitstamp public API"},
            {"label": "Seasons", "value": ", ".join(lab(y) for y in YRS)},
            {"label": "Bear seasons", "value": "below the 200-day SMA on Nov 27: " + ", ".join(lab(y) for y in BEAR)}] + list(extra)
def dump(name, rows):
    json.dump({"rows": rows, "meta": meta()}, open(f"{OUT}/{name}.json", "w"), separators=(",", ":"))

# 1. path: median cumulative % from the Nov 27 close
path = []
for k in range(NDAYS):
    d26 = S0 + timedelta(k); vals = {}
    for y in YRS:
        d = date(y, 11, 28) + timedelta(k)
        if d in C: vals[y] = pct(C[date(y, 11, 27)], C[d])
    path.append({"date": d26.isoformat(), "day": d26.strftime("%b %d"),
                 "all_median": round(st.median(vals.values()), 1),
                 "bear_median": round(st.median([vals[y] for y in BEAR if y in vals]), 1)})
dump("path", path)

# 2. calendar days (same calendar date in each past season)
days = []
for k in range(NDAYS):
    d26 = S0 + timedelta(k); v = []; bv = []
    for y in YRS:
        yy = y + (1 if d26.month <= 2 else 0)
        try: d = date(yy, d26.month, d26.day)
        except ValueError: continue
        if d in C and d - timedelta(1) in C:
            v.append(pct(C[d - timedelta(1)], C[d]))
            if y in BEAR: bv.append(v[-1])
    days.append({"date": d26.isoformat(), "weekday_2026": d26.strftime("%a"), "median_return": round(st.median(v), 2),
                 "avg_return": round(st.mean(v), 2), "up_years": sum(x > 0 for x in v), "years": len(v),
                 "bear_median_return": round(st.median(bv), 2) if bv else 0, "bear_up_years": sum(x > 0 for x in bv), "bear_years": len(bv)})
dump("days", days)

# 3. season extremes (closes)
ext = []
for y in YRS:
    seg = {d: c for d, c in C.items() if date(y, 11, 28) <= d <= date(y + 1, 2, 28)}
    lo = min(seg, key=seg.get); hi = max(seg, key=seg.get)
    ext.append({"season": lab(y), "bear": "Yes" if y in BEAR else "No",
                "low_date": lo.isoformat(), "low_close": round(seg[lo]), "high_date": hi.isoformat(), "high_close": round(seg[hi]),
                "season_return": round(pct(C[date(y, 11, 27)], C[date(y + 1, 2, 28)]), 1)})
dump("extremes", ext)
print("seasonal_path", len(YRS), "seasons, bear", BEAR, "days", len(days))
